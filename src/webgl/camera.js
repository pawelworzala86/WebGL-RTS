const { mat4, vec3 } = glMatrix

function toRadian(a) {
    return a * Math.PI / 180;
}

function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value))
}

export class Camera {
    constructor(position = [0, 10, 10], target = [0, 0, 0], mode = 'RTS') {
        // Pozycja i cel (punkt na ziemi, wokół którego krąży kamera)
        this.position = vec3.fromValues(...position);
        this.target = vec3.fromValues(...target);
        this.worldUp = vec3.fromValues(0, 1, 0);

        // Kąty widoku RTS (stopnie)
        this.yaw = -90.0;     // Kąt obrotu wokół osi Y (poziomy)
        this.pitch = -45.0;   // Pochylenie w dół (pionowy)
        this.distance = 15.0; // Dystans od punktu docelowego (target)

        // Limity dla kamery RTS
        this.minDistance = 3.0;
        this.maxDistance = 50.0;
        this.minPitch = -85.0;
        this.maxPitch = -10.0;

        // Wektory kierunkowe
        this.front = vec3.create();
        this.right = vec3.create();
        this.up = vec3.create();

        // Parametry prędkości i czułości
        this.movementSpeed = 12.0;
        this.mouseSensitivity = 0.15;
        this.fpsMouseSensitivity = 0.1;
        this.zoomSensitivity = 0.001;
        this.followTarget = null;
        this.followDistance = 5;
        this.followHeight = 1.2;
        this.followSmoothing = 8;
        this.steeringMode = null;

        this.eve = {
            pivot: vec3.clone(this.target),
            desiredPivot: vec3.clone(this.target),
            yaw: toRadian(this.yaw),
            desiredYaw: toRadian(this.yaw),
            pitch: toRadian(this.pitch),
            desiredPitch: toRadian(this.pitch),
            distance: this.followDistance,
            desiredDistance: this.followDistance,
            minDist: 2.5,
            maxDist: 12,
            damping: 8,
            targetId: null,
            target: null,
        };

        this._mode = 'RTS';
        this._modes = ['RTS', 'FPS', 'TPP', 'EVE'];
        this.updateCameraVectors();
        this.mode = mode;
    }

    get modes() {
        return [...this._modes];
    }

    set modes(modes) {
        const supportedModes = ['RTS', 'FPS', 'TPP', 'EVE'];
        if (!Array.isArray(modes) ||
            modes.length === 0 ||
            modes.some((mode) => !supportedModes.includes(mode)) ||
            !modes.includes('RTS')) {
            throw new RangeError('Camera modes must include RTS and contain only supported modes');
        }

        this._modes = [...new Set(modes)];
        if (!this._modes.includes(this._mode)) this.mode = 'RTS';
    }

    get mode() {
        return this._mode;
    }

    set mode(mode) {
        if (!this._modes.includes(mode) ||
            (['TPP', 'EVE'].includes(mode) && !this.followTarget)) {
            throw new RangeError(`Unsupported camera mode: ${mode}`);
        }
        if (mode === this._mode) return;

        if (mode === 'RTS') {
            this.followTarget = null;
            this.eve.target = null;
            this.eve.targetId = null;
            this.pitch = Math.max(this.minPitch, Math.min(this.maxPitch, this.pitch));
            this.updateCameraVectors();
            vec3.scaleAndAdd(this.target, this.position, this.front, this.distance);
            this._mode = 'RTS';
            this.updatePositionFromTarget();
            return;
        }

        this.followTarget = null;
        this._mode = mode;
    }

    follow(model, mode = 'TPP') {
        if (!this._modes.includes(mode) || !['TPP', 'EVE'].includes(mode)) return false;
        if (!model?.position) return false;
        this.followTarget = model;
        this._mode = mode;
        if (mode === 'EVE') {
            if (typeof model.getFlightBasis === 'function') {
                const { forward } = model.getFlightBasis();
                this.yaw = Math.atan2(forward[2], forward[0]) * 180 / Math.PI;
                this.pitch = Math.asin(
                    Math.max(-1, Math.min(1, forward[1]))
                ) * 180 / Math.PI;
            }
            this.pitch = clamp(
                this.pitch,
                -180 / Math.PI * (Math.PI / 2 - 0.01),
                180 / Math.PI * (Math.PI / 2 - 0.01)
            );
            vec3.copy(this.target, model.position);
            vec3.copy(this.eve.pivot, model.position);
            vec3.copy(this.eve.desiredPivot, model.position);
            this.eve.yaw = toRadian(this.yaw);
            this.eve.desiredYaw = this.eve.yaw;
            this.eve.pitch = toRadian(this.pitch);
            this.eve.desiredPitch = this.eve.pitch;
            this.eve.distance = this.followDistance;
            this.eve.desiredDistance = this.followDistance;
            this.focusTarget(model, true);
            this.updateCameraVectors();
            this.updateEvePosition();
        }
        return true;
    }

    focusTarget(target, immediate = false) {
        if (!target?.position) return false;
        this.eve.target = target;
        this.eve.targetId = target.id ?? target;
        vec3.copy(this.eve.desiredPivot, target.position);
        if (immediate) {
            vec3.copy(this.eve.pivot, target.position);
            vec3.copy(this.target, target.position);
        }
        return true;
    }

    clearFocus() {
        if (!this.followTarget) return;
        this.focusTarget(this.followTarget);
    }
    // Zwraca macierz widoku (View Matrix) dla WebGL
    getViewMatrix() {
        let view = mat4.create();
        if (this.mode === 'FPS') {
            let target = vec3.create();
            vec3.add(target, this.position, this.front);
            mat4.lookAt(view, this.position, target, this.up);
        } else {
            mat4.lookAt(view, this.position, this.target, this.worldUp);
        }
        return view;
    }

    updateFollow(deltaTime) {
        if (!['TPP', 'EVE'].includes(this.mode) || !this.followTarget) return;

        const model = this.followTarget;
        if (this.mode === 'EVE') {
            const safeDeltaTime = clamp(Number.isFinite(deltaTime) ? deltaTime : 0, 0, 0.05);
            const smoothing = 1 - Math.exp(-this.eve.damping * safeDeltaTime);
            const focus = this.eve.target;
            if (focus?.position) vec3.copy(this.eve.desiredPivot, focus.position);
            vec3.lerp(this.eve.pivot, this.eve.pivot, this.eve.desiredPivot, smoothing);
            this.eve.yaw += (this.eve.desiredYaw - this.eve.yaw) * smoothing;
            this.eve.pitch += (this.eve.desiredPitch - this.eve.pitch) * smoothing;
            this.eve.distance +=
                (this.eve.desiredDistance - this.eve.distance) * smoothing;
            vec3.copy(this.target, this.eve.pivot);
            this.yaw = this.eve.desiredYaw * 180 / Math.PI;
            this.pitch = this.eve.desiredPitch * 180 / Math.PI;
            this.updateEvePosition();
            return;
        }

        const basis = model.getFlightBasis()
        const desiredPosition = vec3.fromValues(
            model.position[0] - basis.forward[0] * this.followDistance +
                basis.up[0] * this.followHeight,
            model.position[1] - basis.forward[1] * this.followDistance +
                basis.up[1] * this.followHeight,
            model.position[2] - basis.forward[2] * this.followDistance +
                basis.up[2] * this.followHeight
        );
        const desiredTarget = vec3.fromValues(
            model.position[0] + basis.forward[0] * 2,
            model.position[1] + basis.forward[1] * 2 + 0.4,
            model.position[2] + basis.forward[2] * 2
        );
        const smoothing = 1 - Math.exp(-this.followSmoothing * deltaTime);
        vec3.lerp(this.position, this.position, desiredPosition, smoothing);
        vec3.lerp(this.target, this.target, desiredTarget, smoothing);
    }

    // Poruszanie punktem target po płaszczyźnie XZ (WSAD)
    processKeyboard(direction, deltaTime) {
        if (this.mode === 'FPS') {
            let velocity = this.movementSpeed * deltaTime;
            if (direction === 'FORWARD') {
                vec3.scaleAndAdd(this.position, this.position, this.front, velocity);
            }
            if (direction === 'BACKWARD') {
                vec3.scaleAndAdd(this.position, this.position, this.front, -velocity);
            }
            if (direction === 'LEFT') {
                vec3.scaleAndAdd(this.position, this.position, this.right, -velocity);
            }
            if (direction === 'RIGHT') {
                vec3.scaleAndAdd(this.position, this.position, this.right, velocity);
            }
            return;
        }

        let velocity = this.movementSpeed * deltaTime;
        let forwardXZ = vec3.fromValues(this.front[0], 0, this.front[2]);
        vec3.normalize(forwardXZ, forwardXZ);
        let rightXZ = vec3.fromValues(this.right[0], 0, this.right[2]);
        vec3.normalize(rightXZ, rightXZ);

        if (direction === 'FORWARD') {
            vec3.scaleAndAdd(this.target, this.target, forwardXZ, velocity);
        }
        if (direction === 'BACKWARD') {
            vec3.scaleAndAdd(this.target, this.target, forwardXZ, -velocity);
        }
        if (direction === 'LEFT') {
            vec3.scaleAndAdd(this.target, this.target, rightXZ, -velocity);
        }
        if (direction === 'RIGHT') {
            vec3.scaleAndAdd(this.target, this.target, rightXZ, velocity);
        }

        this.updatePositionFromTarget();
    }

    // Obrót (orbitowanie) wokół punktu target (np. Prawym przyciskiem myszy)
    processMouseOrbit(xoffset, yoffset) {
        if (this.mode === 'EVE') {
            const epsilon = 0.01;
            this.eve.desiredYaw += toRadian(xoffset * this.mouseSensitivity);
            this.eve.desiredPitch = clamp(
                this.eve.desiredPitch + toRadian(yoffset * this.mouseSensitivity),
                -Math.PI / 2 + epsilon,
                Math.PI / 2 - epsilon
            );
            this.yaw = this.eve.desiredYaw * 180 / Math.PI;
            this.pitch = this.eve.desiredPitch * 180 / Math.PI;
            return;
        }

        const sensitivity = this.mode === 'FPS' ? this.fpsMouseSensitivity : this.mouseSensitivity;
        xoffset *= sensitivity;
        yoffset *= sensitivity;

        this.yaw += xoffset;
        this.pitch += yoffset;

        if (this.mode === 'FPS') {
            this.pitch = Math.max(-89.0, Math.min(89.0, this.pitch));
        } else {
            this.pitch = Math.max(this.minPitch, Math.min(this.maxPitch, this.pitch));
        }

        this.updateCameraVectors();
    }

    // Zooming (Scroll myszy)
    processMouseScroll(yoffset) {
        if (this.mode === 'EVE') {
            this.eve.desiredDistance = clamp(
                this.eve.desiredDistance * Math.exp(yoffset * this.zoomSensitivity),
                this.eve.minDist,
                this.eve.maxDist
            );
            this.followDistance = this.eve.desiredDistance;
            return;
        }
        if (this.mode === 'TPP') {
            this.followDistance = clamp(
                this.followDistance * Math.exp(yoffset * this.zoomSensitivity),
                2.5,
                12
            );
            return
        }
        if (this.mode === 'FPS') return;

        this.distance *= Math.exp(yoffset * this.zoomSensitivity);
        
        // Ograniczenia zooma
        this.distance = Math.max(this.minDistance, Math.min(this.maxDistance, this.distance));

        this.updatePositionFromTarget();
    }

    // Aktualizacja wektorów front, right, up
    updateCameraVectors() {
        let front = vec3.create();
        front[0] = Math.cos(toRadian(this.yaw)) * Math.cos(toRadian(this.pitch));
        front[1] = Math.sin(toRadian(this.pitch));
        front[2] = Math.sin(toRadian(this.yaw)) * Math.cos(toRadian(this.pitch));
        
        vec3.normalize(this.front, front);

        vec3.cross(this.right, this.front, this.worldUp);
        vec3.normalize(this.right, this.right);

        vec3.cross(this.up, this.right, this.front);
        vec3.normalize(this.up, this.up);

        if (this.mode === 'RTS') this.updatePositionFromTarget();
    }

    // Oblicza pozycję kamery na podstawie target, kątów i dystansu
    updatePositionFromTarget(distance = this.distance) {
        // Pozycja = Target - (Front * Distance)
        let offset = vec3.create();
        vec3.scale(offset, this.front, distance);
        vec3.sub(this.position, this.target, offset);
    }

    updateEvePosition() {
        const cosine = Math.cos(this.eve.pitch);
        const offset = vec3.fromValues(
            -Math.cos(this.eve.yaw) * cosine * this.eve.distance,
            -Math.sin(this.eve.pitch) * this.eve.distance,
            -Math.sin(this.eve.yaw) * cosine * this.eve.distance
        );
        vec3.add(this.position, this.eve.pivot, offset);
        this.front[0] = -offset[0] / this.eve.distance;
        this.front[1] = -offset[1] / this.eve.distance;
        this.front[2] = -offset[2] / this.eve.distance;
        vec3.cross(this.right, this.front, this.worldUp);
        vec3.normalize(this.right, this.right);
        vec3.cross(this.up, this.right, this.front);
        vec3.normalize(this.up, this.up);
    }
}

export default Camera;