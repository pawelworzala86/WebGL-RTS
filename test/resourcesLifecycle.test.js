import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'

const context = {}
runInNewContext(readFileSync(new URL('../dist/gl-matrix-min.js', import.meta.url), 'utf8'), context)
globalThis.glMatrix = context.glMatrix
const { default: Scene } = await import('../src/webgl/scene.js')
const { default: Mesh } = await import('../src/webgl/mesh.js')
const { default: Shader } = await import('../src/webgl/shader.js')
const { default: Texture } = await import('../src/webgl/texture.js')

test('disposing a scene releases its mesh buffers and vertex arrays', () => {
    const deletedBuffers = []
    const deletedVertexArrays = []
    const gl = {
        deleteBuffer: (buffer) => deletedBuffers.push(buffer),
        deleteVertexArray: (array) => deletedVertexArrays.push(array),
    }
    const root = new Scene(gl)
    const mesh = new Mesh(gl, null)
    const positionBuffer = {}
    const indexBuffer = {}
    const vertexArray = {}
    mesh.buffer = { position: positionBuffer, indices: indexBuffer }
    mesh.vaos = new Map([['program', vertexArray]])
    root.childrens.push(mesh)

    root.dispose()

    assert.deepEqual(deletedBuffers, [positionBuffer, indexBuffer])
    assert.deepEqual(deletedVertexArrays, [vertexArray])
    assert.deepEqual(root.childrens, [])
    assert.equal(mesh.vaos.size, 0)
    assert.deepEqual(mesh.buffer, {})
})

test('WebGL resources shared by equivalent model instances are cached per context', async () => {
    const firstContext = {}
    const secondContext = {}
    const originalCompile = Shader.compile
    let compilations = 0
    Shader.compile = async (gl, name) => {
        compilations++
        return { gl, name, program: {} }
    }

    try {
        const first = await Shader.create(firstContext, 'textured')
        const repeated = await Shader.create(firstContext, 'textured')
        const second = await Shader.create(secondContext, 'textured')
        assert.equal(first, repeated)
        assert.notEqual(first, second)
        assert.equal(compilations, 2)
    } finally {
        Shader.compile = originalCompile
    }

    const gl = {
        TEXTURE_2D: 1,
        RGBA: 2,
        UNSIGNED_BYTE: 3,
        LINEAR: 4,
        CLAMP_TO_EDGE: 5,
        createTexture: () => ({}),
        bindTexture() {},
        texImage2D() {},
        texParameteri() {},
        generateMipmap() {},
    }
    const originalImage = globalThis.Image
    globalThis.Image = class {}
    try {
        assert.equal(Texture.createWhiteTexture(gl), Texture.createWhiteTexture(gl))
        assert.equal(Texture.load(gl, '/shared.png'), Texture.load(gl, '/shared.png'))
        assert.notEqual(Texture.load(gl, '/first.png'), Texture.load(gl, '/second.png'))
    } finally {
        globalThis.Image = originalImage
    }
})
