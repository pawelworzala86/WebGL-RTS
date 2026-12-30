import MovableModel from './model/game/movableModel.js'
import { getStaticObstacles } from './collision.js'

export class Controls{
    constructor(canvas, camera, getSelectedModels, getModels, floorY = null){
        let isRotating = false;
        let pointerStart = null;
        let pointerDragged = false;
        let suppressNextClick = false;
        this.camera = camera;
        this.getSelectedModels = getSelectedModels;
        this.getModels = getModels;
        this.controlledModel = null;
        this.floorY = floorY;
        
        this.movementKeys = new Set([
            'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'ShiftLeft', 'ShiftRight',
        ]);
        this.keys = new Set();
        
        window.addEventListener('keydown', (e) => {
            if (e.code === 'Tab') {
                e.preventDefault();
                if (!e.repeat) {
                    if (['TPP', 'EVE'].includes(this.camera.mode)) {
                        if (this.camera.mode === 'TPP' && this.controlledModel) {
                            this.controlledModel.setPlayerControlled(false);
                        }
                        this.controlledModel = null;
                        this.camera.mode = 'RTS';
                    } else {
                        const selectedModels = this.getSelectedModels()
                        const model = selectedModels.length === 1 &&
                            selectedModels[0] instanceof MovableModel
                            ? selectedModels[0]
                            : null
                        if (model && this.camera.modes.includes('EVE')) {
                            this.controlledModel = model
                            this.camera.follow(model, 'EVE')
                        } else if (model && this.camera.modes.includes('TPP')) {
                            this.controlledModel = model
                            model.setPlayerControlled(true)
                            this.camera.follow(model)
                        } else if (this.camera.mode === 'RTS' &&
                            this.camera.modes.includes('FPS')) {
                            this.camera.mode = 'FPS'
                        } else if (this.camera.mode === 'FPS') {
                            this.camera.mode = 'RTS'
                        }
                    }
                }
                return;
            }

            if (this.camera.mode === 'EVE' && ['Space', 'KeyX'].includes(e.code)) {
                e.preventDefault();
                this.controlledModel?.setPath([]);
                this.controlledModel?.clearSteeringOrder?.();
                return;
            }

            if (this.camera.mode === 'EVE' && ['Digit1', 'Digit2', 'Digit3'].includes(e.code)) {
                e.preventDefault();
                this.camera.steeringMode = {
                    Digit1: 'ORBIT',
                    Digit2: 'APPROACH',
                    Digit3: 'KEEP_RANGE',
                }[e.code];
                return;
            }

            if (this.movementKeys.has(e.code)) {
                e.preventDefault();
                this.keys.add(e.code);
            }
        });
        
        window.addEventListener('keyup', (e) => this.keys.delete(e.code));
        const resetDragging = () => {
            isRotating = false;
            pointerStart = null;
            pointerDragged = false;
            this.keys.clear();
        };
        window.addEventListener('blur', resetDragging);
        
        // Myszy - Obrót (Prawy przycisk myszy)
        canvas.addEventListener('mousedown', (e) => {
            if (e.button === 0 || e.button === 2) {
                pointerStart = { button: e.button, x: e.clientX, y: e.clientY };
                pointerDragged = false;
            }
            if (e.button === 2) {
                isRotating = true;
            }
        });
        
        canvas.addEventListener('mouseup', (e) => {
            if (e.button === 2) {
                isRotating = false;
            }
            if (pointerStart && pointerStart.button === e.button &&
                Math.hypot(e.clientX - pointerStart.x, e.clientY - pointerStart.y) >= 4) {
                pointerDragged = true;
            }
            suppressNextClick = pointerDragged;
        });

        window.addEventListener('mouseup', (e) => {
            if (!pointerStart || pointerStart.button !== e.button) return;
            if (Math.hypot(e.clientX - pointerStart.x, e.clientY - pointerStart.y) >= 4) {
                pointerDragged = true;
            }
            suppressNextClick = pointerDragged;
            isRotating = false;
        });
        
        canvas.addEventListener('mousemove', (e) => {
            if (this.camera.mode === 'TPP') {
                this.controlledModel.turnPlayer(e.movementX, e.movementY, this.getFlightObstacles())
            } else if (isRotating) {
                if (pointerStart &&
                    Math.hypot(
                        e.clientX - pointerStart.x,
                        e.clientY - pointerStart.y
                    ) >= 4) {
                    pointerDragged = true;
                }
                if (pointerDragged) this.camera.processMouseOrbit(e.movementX, -e.movementY);
            }
        });
        
        // Zoom (Scroll)
        canvas.addEventListener('wheel', (e) => {
            this.camera.processMouseScroll(e.deltaY);
        }, { passive: true });
        
        // Blokada menu kontekstowego po kliknięciu prawym klawiszem
        canvas.addEventListener('contextmenu', (e) => {
            e.preventDefault();
            e.cameraWasDragged = pointerDragged;
            pointerStart = null;
            pointerDragged = false;
        });

        canvas.addEventListener('click', (event) => {
            if (!suppressNextClick) return;
            event.preventDefault();
            event.stopImmediatePropagation?.();
            suppressNextClick = false;
        });

        canvas.addEventListener('pointercancel', () => {
            resetDragging();
            suppressNextClick = false;
        });
    }
    getFlightObstacles() {
        const models = this.getModels()
        return [
            ...getStaticObstacles(models),
            ...models.filter((model) =>
                model instanceof MovableModel && model !== this.controlledModel
            ),
        ]
    }

    processInput(dt) {
        if (this.camera.mode === 'EVE') return;
        if (this.camera.mode === 'TPP') {
            this.controlledModel.updatePlayerFlight({
                forward: Number(this.keys.has('KeyW')) - Number(this.keys.has('KeyS')),
                strafe: Number(this.keys.has('KeyD')) - Number(this.keys.has('KeyA')),
                lift: Number(this.keys.has('KeyE')) - Number(this.keys.has('KeyQ')),
                boost: this.keys.has('ShiftLeft') || this.keys.has('ShiftRight'),
            }, dt, this.getFlightObstacles(), this.floorY);
            return;
        }

        const horizontal = Number(this.keys.has('KeyD')) - Number(this.keys.has('KeyA'));
        const vertical = Number(this.keys.has('KeyW')) - Number(this.keys.has('KeyS'));
        const diagonalScale = horizontal !== 0 && vertical !== 0 ? Math.SQRT1_2 : 1;
        const movementTime = dt * diagonalScale;
    
        if (vertical > 0) this.camera.processKeyboard('FORWARD', movementTime);
        if (vertical < 0) this.camera.processKeyboard('BACKWARD', movementTime);
        if (horizontal < 0) this.camera.processKeyboard('LEFT', movementTime);
        if (horizontal > 0) this.camera.processKeyboard('RIGHT', movementTime);
    }
}

export default Controls