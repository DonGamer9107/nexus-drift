import * as THREE from 'three'

export class KeyboardState {
  constructor() {
    this.throttle = 0   // positive = forward (W or Up), negative = backward (S or Down)
    this.steer = 0      // positive = right (D or Right), negative = left (A or Left)
    this.brake = 0      // positive = braking
    this.handbrake = false
    this.boost = false
    this.startPressed = false
    this.pausePressed = false
    this.cameraPressed = false
    this.honkPressed = false
    this.timePressed = false
    this.qualityPressed = false
    this.mutePressed = false
    this.resetPressed = false

    this._pressedThisFrame = new Set()

    window.addEventListener('keydown', this._onKeyDown.bind(this))
    window.addEventListener('keyup', this._onKeyUp.bind(this))
    window.addEventListener('visibilitychange', this._onVisibility.bind(this))
  }

  _onKeyDown(e) {
    // Prevent page scroll on Space/Arrows
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
      e.preventDefault()
    }

    this._pressedThisFrame.add(e.code)

    switch (e.code) {
      case 'KeyW': this.throttle = 1; break
      case 'ArrowUp': this.throttle = 1; break
      case 'KeyS': this.throttle = -1; break
      case 'ArrowDown': this.throttle = -1; break
      case 'KeyA': this.steer = -1; break
      case 'ArrowLeft': this.steer = -1; break
      case 'KeyD': this.steer = 1; break
      case 'ArrowRight': this.steer = 1; break
      case 'Space': this.handbrake = true; break
      case 'ShiftLeft': this.boost = true; break
      case 'ShiftRight': this.boost = true; break
      case 'Enter': this.startPressed = true; break
      case 'Escape': this.pausePressed = true; break
      case 'KeyC': this.cameraPressed = true; break
      case 'KeyH': this.honkPressed = true; break
      case 'KeyT': this.timePressed = true; break
      case 'KeyQ': this.qualityPressed = true; break
      case 'KeyM': this.mutePressed = true; break
      case 'KeyR': this.resetPressed = true; break
    }
  }

  _onKeyUp(e) {
    switch (e.code) {
      case 'KeyW': if (this.throttle > 0) this.throttle = 0; break
      case 'ArrowUp': if (this.throttle > 0) this.throttle = 0; break
      case 'KeyS': if (this.throttle < 0) this.throttle = 0; break
      case 'ArrowDown': if (this.throttle < 0) this.throttle = 0; break
      case 'KeyA': if (this.steer < 0) this.steer = 0; break
      case 'ArrowLeft': if (this.steer < 0) this.steer = 0; break
      case 'KeyD': if (this.steer > 0) this.steer = 0; break
      case 'ArrowRight': if (this.steer > 0) this.steer = 0; break
      case 'Space': this.handbrake = false; break
      case 'ShiftLeft': if (this.boost) this.boost = false; break
      case 'ShiftRight': if (this.boost) this.boost = false; break
      case 'Enter': this.startPressed = false; break
      case 'Escape': this.pausePressed = false; break
      case 'KeyC': this.cameraPressed = false; break
      case 'KeyH': this.honkPressed = false; break
      case 'KeyT': this.timePressed = false; break
      case 'KeyQ': this.qualityPressed = false; break
      case 'KeyM': this.mutePressed = false; break
      case 'KeyR': this.resetPressed = false; break
    }
  }

  _onVisibility() {
    // Auto-pause when tab hidden
    this.throttle = 0; this.steer = 0; this.handbrake = false; this.boost = false
  }

  // Call once per frame; returns true if any key was pressed this frame
  flushPressed() {
    const pressed = [...this._pressedThisFrame]
    this._pressedThisFrame.clear()
    return pressed.length > 0
  }
}