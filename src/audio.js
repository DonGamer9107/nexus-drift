import * as THREE from 'three'

export class AudioEngine {
  constructor({ volume = 0.6, onMuteChange }) {
    this.volume = volume
    this.onMuteChange = onMuteChange
    this.context = null
    this.masterGain = null
    this.engineOsc = null
    this.boostGain = null
    this.driftNoise = null
    this.isInit = false
    this.muted = false
    this.initPromise = null
  }

  async init() {
    if (this.isInit) return this.initPromise

    try {
      this.context = new (window.AudioContext || window.webkitAudioContext)()
      this.masterGain = this.context.createGain()
      this.masterGain.gain.value = this.volume
      this.masterGain.connect(this.context.destination)
      this.isInit = true
      this.initPromise = Promise.resolve()
      this._setupUIListening()
      return this.initPromise
    } catch (e) {
      console.warn('AudioContext creation failed', e)
      this.isInit = true // mark as attempted
      this.initPromise = Promise.reject(e)
      return this.initPromise
    }
  }

  _setupUIListening() {
    // Unmute on first user gesture (click/touch) if browser requires
    const allowUnmute = () => {
      if (this.context && this.context.state === 'suspended') {
        this.context.resume()
      }
      // After gesture, we consider audio "unlocked"
      document.removeEventListener('click', allowUnmute)
      document.removeEventListener('touchstart', allowUnmute)
    }
    document.addEventListener('click', allowUnmute, { once: true })
    document.addEventListener('touchstart', allowUnmute, { once: true })
  }

  setMuted(muted) {
    this.muted = muted
    if (this.masterGain) {
      this.masterGain.gain.value = muted ? 0 : this.volume
    }
    if (this.onMuteChange) this.onMuteChange(muted)
  }

  update({ speed, boosting, drifting }) {
    // if not initialized, skip; main will call after init
    if (!this.context) return

    // Engine sound: sawtooth osc 40→120 Hz by speed, lowpass filter
    if (!this.engineOsc) {
      this.engineOsc = this.context.createOscillator()
      this.engineOsc.type = 'sawtooth'
      this.engineFilter = this.context.createBiquadFilter()
      this.engineFilter.type = 'lowpass'
      this.engineFilter.frequency.value = 40
      this.engineOsc.connect(this.engineFilter)
      this.engineFilter.connect(this.masterGain)
      this.engineOsc.start()
    }

    // Pitch by speed: 40 Hz at standstill, 120 Hz at max speed
    const pitch = 40 + (speed / 165) * 80 // maxSpeed ~165 km/h
    this.engineFilter.frequency.value = pitch

    // Boost whoosh when boosting
    if (boosting && !this.boostGain) {
      // Create a simple noise using a short burst of filtered white-noise-like oscillator
      // Web Audio has no createWhiteNoise, so use a random-frequency oscillator
      const whoosh = this.context.createOscillator()
      whoosh.frequency.value = Math.random() * 500 + 100
      whoosh.type = 'triangle'
      this.boostGain = this.context.createGain()
      this.boostGain.gain.value = 0.3
      whoosh.connect(this.boostGain)
      this.boostGain.connect(this.masterGain)
      whoosh.start()
      setTimeout(() => { whoosh.stop(); this.boostGain.disconnect(); this.boostGain = null }, 500)
    } else if (!boosting && this.boostGain) {
      this.boostGain.disconnect()
      this.boostGain = null
    }

    // Drift noise while sliding
    if (drifting && !this.driftNoise) {
      // Simple noise-like oscillator
      const drift = this.context.createOscillator()
      drift.frequency.value = Math.random() * 200 + 100
      const driftFilter = this.context.createBiquadFilter()
      driftFilter.type = 'bandpass'
      driftFilter.frequency.value = Math.random() * 100 + 50
      drift.connect(driftFilter)
      driftFilter.connect(this.masterGain)
      drift.start()
      setTimeout(() => { drift.stop(); this.driftNoise = null }, 800)
    }
  }
}