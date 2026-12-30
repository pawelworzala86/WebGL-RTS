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

test('TEST camera follows an orbitable model at follow distance', () => {
    const model = movable()
    const camera = new Camera([0, 10, 15])
    camera.modes = ['RTS', 'TEST']

    assert.equal(camera.follow(model, 'TEST'), true)
    assert.equal(camera.mode, 'TEST')
    assert.ok(Math.abs(glMatrix.vec3.distance(camera.position, model.position) -
        camera.followDistance) < 1e-6)

    const previousYaw = camera.yaw
    camera.processMouseOrbit(100, 0)
    assert.notEqual(camera.yaw, previousYaw)

    model.position = [4, 3, -2]
    camera.updateFollow(1)
    assert.ok(glMatrix.vec3.distance(camera.target, model.position) < 0.01)
    assert.ok(Math.abs(glMatrix.vec3.distance(camera.position, model.position) -
        camera.followDistance) < 0.01)
})

test('TAB enters and leaves TEST mode only for a selected movable model', () => {
    const windowListeners = {}
    globalThis.window = {
        addEventListener: (name, listener) => { windowListeners[name] = listener },
    }
    const canvasListeners = {}
    const canvas = {
        addEventListener: (name, listener) => { canvasListeners[name] = listener },
    }
    const model = movable()
    model.turnPlayer = () => assert.fail('TEST mode must not turn the model with camera input')
    const camera = new Camera()
    camera.modes = ['RTS', 'TEST']
    const controls = new Controls(canvas, camera, () => [model], () => [model])

    let prevented = false
    windowListeners.keydown({
        code: 'Tab',
        repeat: false,
        preventDefault: () => { prevented = true },
    })
    assert.equal(prevented, true)
    assert.equal(camera.mode, 'TEST')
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

test('left click in TEST mode sends the followed model to the ground point', () => {
    const canvasListeners = {}
    const canvas = {
        addEventListener: (name, listener) => { canvasListeners[name] = listener },
    }
    const model = movable([2, 3, 4])
    let commandPath = null
    model.setPath = (path) => { commandPath = path }
    const camera = new Camera()
    camera.modes = ['RTS', 'TEST']
    camera.follow(model, 'TEST')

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

test('right click in TEST mode only issues an attack order against an enemy', () => {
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
    camera.modes = ['RTS', 'TEST']
    camera.follow(attacker, 'TEST')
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
