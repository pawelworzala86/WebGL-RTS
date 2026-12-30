const { mat4 } = glMatrix

export class Scene{
    constructor(gl){
        this.gl = gl
        this.childrens = []
        this.model = mat4.create()
    }
    render(uniforms,modelMatrix=mat4.create(),material=null){
        for(const children of this.childrens){
            if (!this.renderMatrix) this.renderMatrix = mat4.create()
            const matrix = this.renderMatrix
            mat4.multiply(matrix, modelMatrix, this.model)
            children.render(uniforms,matrix,material)
        }
    }

    dispose(){
        for (const child of this.childrens || []) {
            child.dispose?.()
        }
        if (this.childrens) this.childrens.length = 0
    }
}

export default Scene