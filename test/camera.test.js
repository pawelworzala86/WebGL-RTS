import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'

const context = {}
runInNewContext(
    readFileSync(new URL('../dist/gl-matrix-min.js', import.meta.url), 'utf8'),
    context
)
globalThis.glMatrix = context.glMatrix

const { default: Camera } = await import('../src/webgl/camera.js')
const { default: Controls } = await import('../src/webgl/controls.js')
const { default: MovableModel } = await import(
    '../src/webgl/model/game/movableModel.js'
)
const { default: installCommands } = await import('../src/webgl/commands.js')

function movable(position = [0, 1, 0]) {
    return Object.assign(Object.create(MovableModel.prototype), {
        position: [...position],
        rotationY: 0,
        pitch: 0,
    })
}

test('EVE camera follows an orbitable model at follow distance', () => {
    const model = movable()
    const camera = new Camera([0, 10, 15])
    camera.modes = ['RTS', 'EVE']

    assert.equal(camera.follow(model, 'EVE'), true)
    assert.equal(camera.mode, 'EVE')
    assert.ok(Math.abs(glMatrix.vec3.distance(camera.position, model.position) -
        camera.followDistance) < 1e-6)
    assert.ok(camera.position[2] < model.position[2])

    const previousYaw = camera.yaw
    camera.processMouseOrbit(100, 0)
    assert.notEqual(camera.yaw, previousYaw)

    model.position = [4, 3, -2]
    for (let frame = 0; frame < 40; frame++) camera.updateFollow(0.05)
    assert.ok(glMatrix.vec3.distance(camera.target, model.position) < 0.01)
    assert.ok(Math.abs(glMatrix.vec3.distance(camera.position, model.position) -
        camera.followDistance) < 0.01)
})

test('TAB enters and leaves EVE mode only for a selected movable model', () => {
    const windowListeners = {}
    globalThis.window = {
        addEventListener: (name, listener) => { windowListeners[name] = listener },
    }
    const canvasListeners = {}
    const canvas = {
        addEventListener: (name, listener) => { canvasListeners[name] = listener },
    }
    const model = movable()
    model.turnPlayer = () => assert.fail('EVE mode must not turn the model with camera input')
    const camera = new Camera()
    camera.modes = ['RTS', 'EVE']
    const controls = new Controls(canvas, camera, () => [model], () => [model])

    let prevented = false
    windowListeners.keydown({
        code: 'Tab',
        repeat: false,
        preventDefault: () => { prevented = true },
    })
    assert.equal(prevented, true)
    assert.equal(camera.mode, 'EVE')
    assert.equal(controls.controlledModel, model)
    assert.equal(model.isPlayerControlled, undefined)

    canvasListeners.mousedown({ button: 2, clientX: 0, clientY: 0 })
    const yaw = camera.yaw
    canvasListeners.mousemove({
        movementX: 20,
        movementY: 5,
        clientX: 20,
        clientY: 5,
    })
    assert.notEqual(camera.yaw, yaw)
    canvasListeners.mouseup({ button: 2, clientX: 20, clientY: 5 })
    const contextmenu = { preventDefault() {} }
    canvasListeners.contextmenu(contextmenu)
    assert.equal(contextmenu.cameraWasDragged, true)

    windowListeners.keydown({
        code: 'Tab',
        repeat: false,
        preventDefault() {},
    })
    assert.equal(camera.mode, 'RTS')
    assert.equal(controls.controlledModel, null)
})

test('left click in EVE mode sends the followed model to the ground point', () => {
    const canvasListeners = {}
    const canvas = {
        addEventListener: (name, listener) => { canvasListeners[name] = listener },
    }
    const model = movable([2, 3, 4])
    let commandPath = null
    model.setPath = (path) => { commandPath = path }
    const camera = new Camera()
    camera.modes = ['RTS', 'EVE']
    camera.follow(model, 'EVE')

    installCommands({
        canvas,
        models: [model],
        getSelectedModels: () => [],
        camera,
        getCanvasPixel: () => [10, 20],
        getGroundPoint: (x, y) => {
            assert.deepEqual([x, y], [10, 20])
            return [8, 0, -5]
        },
        intersect: { models: [model] },
        projection: null,
    })
    canvasListeners.click({})

    assert.deepEqual(commandPath.map((point) => [...point]), [[8, 3, -5]])
})

test('right click in EVE mode only issues an attack order against an enemy', () => {
    const canvasListeners = {}
    const canvas = {
        addEventListener: (name, listener) => { canvasListeners[name] = listener },
    }
    const attacker = movable([0, 1, 0])
    attacker.group = 'player'
    attacker.defines = { canAttack: true }
    attacker.collisionRadius = 0.5
    attacker.collisionGeometry = {
        position: [-0.5, 0, 0, 0.5, 0, 0, 0, 0, 0.5],
        indices: [0, 1, 2],
    }
    attacker.bbox = {
        min: [-0.5, -0.5, -0.5],
        max: [0.5, 0.5, 0.5],
    }
    let attackTarget = null
    let path = null
    attacker.setAttackTarget = (target, attackPath) => {
        attackTarget = target
        path = attackPath
    }
    const enemy = movable([4, 1, 4])
    enemy.group = 'enemy'
    enemy.health = 100
    enemy.collisionRadius = 1
    enemy.bbox = {
        min: [-1, -1, -1],
        max: [1, 1, 1],
    }
    const camera = new Camera()
    camera.modes = ['RTS', 'EVE']
    camera.follow(attacker, 'EVE')
    let hit = null

    installCommands({
        canvas,
        models: [attacker, enemy],
        getSelectedModels: () => [attacker],
        intersect: {
            models: [attacker, enemy],
            get: () => hit,
        },
        projection: null,
        camera,
        getCanvasPixel: () => [0, 0],
        getGroundPoint: () => [10, 0, 10],
        playerGroup: 'player',
    })

    canvasListeners.contextmenu({ preventDefault() {} })
    assert.equal(attackTarget, null)
    assert.equal(path, null)

    hit = { model: enemy }
    canvasListeners.contextmenu({
        preventDefault() {},
        cameraWasDragged: true,
    })
    assert.equal(attackTarget, null)
    assert.equal(path, null)

    canvasListeners.contextmenu({ preventDefault() {} })
    assert.equal(attackTarget, enemy)
    assert.ok(path.length > 0)
})

test('EVE orbit and zoom are damped, bounded and safe for long frames', () => {
    const model = movable()
    const camera = new Camera()
    camera.modes = ['RTS', 'EVE']
    camera.follow(model, 'EVE')

    const initialPosition = [...camera.position]
    const initialDistance = camera.eve.distance
    camera.processMouseOrbit(120, -10000)
    camera.processMouseScroll(100000)
    assert.deepEqual([...camera.position], initialPosition)
    assert.ok(camera.eve.desiredDistance <= camera.eve.maxDist)
    assert.ok(camera.eve.desiredPitch > -Math.PI / 2)

    camera.updateFollow(100)
    assert.notDeepEqual([...camera.position], initialPosition)
    assert.ok(camera.eve.distance > initialDistance)
    assert.ok(camera.eve.distance < camera.eve.desiredDistance)
    assert.ok(Math.abs(glMatrix.vec3.distance(camera.position, model.position) -
        camera.eve.distance) < 1e-6)
})

test('EVE focus target transitions pivot smoothly', () => {
    const ship = movable([0, 1, 0])
    const asteroid = movable([8, 3, 4])
    asteroid.id = 'asteroid'
    const camera = new Camera()
    camera.modes = ['RTS', 'EVE']
    camera.follow(ship, 'EVE')

    assert.equal(camera.focusTarget(asteroid), true)
    assert.equal(camera.eve.targetId, 'asteroid')
    camera.updateFollow(0.016)
    assert.ok(glMatrix.vec3.distance(camera.target, ship.position) > 0)
    assert.ok(glMatrix.vec3.distance(camera.target, asteroid.position) < 11)

    for (let frame = 0; frame < 100; frame++) camera.updateFollow(0.05)
    assert.ok(glMatrix.vec3.distance(camera.target, asteroid.position) < 0.01)
    assert.ok(Math.abs(glMatrix.vec3.distance(camera.position, asteroid.position) -
        camera.eve.distance) < 1e-6)
})

test('small pointer movement remains a click while drag starts camera orbit', () => {
    const windowListeners = {}
    globalThis.window = {
        addEventListener: (name, listener) => { windowListeners[name] = listener },
    }
    const canvasListeners = {}
    const canvas = {
        addEventListener: (name, listener) => { canvasListeners[name] = listener },
    }
    const camera = new Camera()
    camera.modes = ['RTS', 'EVE']
    camera.follow(movable(), 'EVE')
    new Controls(canvas, camera, () => [], () => [])

    canvasListeners.mousedown({ button: 2, clientX: 0, clientY: 0 })
    const yaw = camera.yaw
    canvasListeners.mousemove({
        movementX: 3, movementY: 0, clientX: 2, clientY: 0,
    })
    assert.equal(camera.yaw, yaw)

    canvasListeners.mousemove({
        movementX: 10, movementY: 0, clientX: 6, clientY: 0,
    })
    assert.notEqual(camera.yaw, yaw)
    canvasListeners.mouseup({ button: 2, clientX: 6, clientY: 0 })
    const contextmenu = { preventDefault() {} }
    canvasListeners.contextmenu(contextmenu)
    assert.equal(contextmenu.cameraWasDragged, true)

    canvasListeners.mousedown({ button: 2, clientX: 0, clientY: 0 })
    canvasListeners.mousemove({
        movementX: 10, movementY: 0, clientX: 8, clientY: 0,
    })
    windowListeners.blur()
    const afterBlur = { preventDefault() {} }
    canvasListeners.contextmenu(afterBlur)
    assert.equal(afterBlur.cameraWasDragged, false)
})

test('EVE steering shortcuts stop the ship and select target commands', () => {
    const windowListeners = {}
    globalThis.window = {
        addEventListener: (name, listener) => { windowListeners[name] = listener },
    }
    const canvasListeners = {}
    const canvas = {
        addEventListener: (name, listener) => { canvasListeners[name] = listener },
    }
    const model = movable()
    model.setPath = (path) => { model.path = path }
    model.clearSteeringOrder = () => { model.steeringCleared = true }
    const camera = new Camera()
    camera.modes = ['RTS', 'EVE']
    const controls = new Controls(canvas, camera, () => [model], () => [model])

    windowListeners.keydown({
        code: 'Tab', repeat: false, preventDefault() {},
    })
    windowListeners.keydown({
        code: 'Digit1', repeat: false, preventDefault() {},
    })
    assert.equal(camera.steeringMode, 'ORBIT')
    windowListeners.keydown({
        code: 'Space', repeat: false, preventDefault() {},
    })
    assert.deepEqual(model.path, [])
    assert.equal(model.steeringCleared, true)
    assert.equal(controls.controlledModel, model)
})

test('EVE number-key steering mode is applied to a right-clicked target', () => {
    const canvasListeners = {}
    const canvas = {
        addEventListener: (name, listener) => { canvasListeners[name] = listener },
    }
    const ship = movable([0, 1, 0])
    ship.collisionRadius = 0.5
    const target = movable([8, 1, 0])
    target.collisionRadius = 0.75
    let order = null
    ship.setSteeringOrder = (mode, steeringTarget, range) => {
        order = { mode, target: steeringTarget, range }
    }
    const camera = new Camera()
    camera.modes = ['RTS', 'EVE']
    camera.follow(ship, 'EVE')
    camera.steeringMode = 'KEEP_RANGE'

    installCommands({
        canvas,
        models: [ship, target],
        getSelectedModels: () => [ship],
        intersect: {
            models: [ship, target],
            get: () => ({ model: target }),
        },
        projection: {},
        camera,
        getCanvasPixel: () => [4, 5],
        getGroundPoint: () => null,
    })

    canvasListeners.contextmenu({ preventDefault() {} })
    assert.equal(order.mode, 'KEEP_RANGE')
    assert.equal(order.target, target)
    assert.ok(order.range >= 2)
    assert.equal(camera.steeringMode, null)
    assert.equal(camera.eve.target, target)
})
