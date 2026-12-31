/*
 * HUD — DOM overlays, minimap, quality pill, toast system
 * All CSS in src/ui/styles.js injected as a <style> tag; DOM created here
 */

export class HUD {
  constructor({ appDiv, scene, world, objectives, vehicle, onQualityCycle, onMuteToggle }) {
    this.appDiv = appDiv
    this.scene = scene
    this.world = world
    this.objectives = objectives
    this.vehicle = vehicle
    this.onQualityCycle = onQualityCycle
    this.onMuteToggle = onMuteToggle

    // Create a stylesheet DOM element
    this.styleTag = document.createElement('style')
    this.styleTag.id = 'hud-styles'
    document.head.appendChild(this.styleTag)
    this._updateStyles()

    // Main HUD container
    this.hud = document.createElement('div')
    this.hud.id = 'hud-root'
    this.appDiv.appendChild(this.hud)

    // Initialize sub-containers
    this._createElements()

    // State
    this.qualityPreset = 'high' // tracks current preset key
    this.muted = false
    this.toastTimer = null

    // Listen to quality changes from the pill
    this.qualityPill.addEventListener('click', () => {
      const newKey = this.onQualityCycle()
      if (newKey) this.qualityPreset = newKey
    })

    this.muteBtn.addEventListener('click', () => {
      this.muted = !this.muted
      this.onMuteToggle(this.muted)
    })
  }

  _updateStyles() {
    // Glassmorphism panels, system font, cyan/magenta accents, no external fonts
    this.styleTag.textContent = `
      :root {
        --hud-bg: rgba(10,10,15,0.75);
        --hud-panel: rgba(20,20,30,0.85);
        --accent-cyan: #0ff;
        --accent-magenta: #f0f;
        --font: system-ui, -apple-system, sans-serif;
        --font-wide: 'Segoe UI', system-ui, sans-serif;
      }
      #hud-root * { font-family: var(--font); box-sizing: border-box; }
      
      /* Top panels */
      #hud-top { position: fixed; top: 8px; left: 50%; transform: translateX(-50%); display: flex; gap: 12px; padding: 8px 12px; background: var(--hud-panel); border-radius: 8px; backdrop-filter: blur(10px); border: 1px solid var(--accent-cyan); color: #eee; font-size: 12px; letter-spacing: 0.5px; }
      
      /* Mission panel left */
      #hud-mission { min-width: 140px; }
      #hud-mission .label { color: var(--accent-cyan); font-weight: 600; }
      #hud-mission .gate { color: #fff; margin-top: 2px; }
      
      /* Collectible counter center */
      #hud-collect { flex: 1; text-align: center; }
      #hud-collect .icon { width: 20px; height: 20px; background: #0ff; border-radius: 50%; display: inline-block; margin-right: 4px; }
      #hud-collect .text { color: #fff; }
      
      /* Quality pill right */
      #hud-quality { min-width: 100px; text-align: right; }
      #hud-quality .pill { background: var(--accent-cyan); color: #0a0a0f; padding: 4px 8px; border-radius: 12px; font-size: 11px; cursor: pointer; user-select: none; }
      #hud-quality .pill:hover { background: #0aa; }
      
      /* Mute button */
      #hud-mute { width: 28px; height: 28px; background: var(--accent-magenta); color: #0a0a0f; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 12px; cursor: pointer; flex-shrink: 0; }
      #hud-mute:hover { background: #e00; }
      
      /* Bottom panels */
      #hud-bottom { position: fixed; bottom: 8px; left: 50%; transform: translateX(-50%); display: flex; gap: 16px; padding: 8px 12px; background: var(--hud-panel); border-radius: 8px; backdrop-filter: blur(10px); border: 1px solid var(--accent-cyan); color: #eee; font-size: 12px; letter-spacing: 0.5px; align-items: center; }
      
      /* Minimap */
      #hud-minimap { position: relative; width: 160px; height: 160px; }
      #hud-minimap canvas { width: 160px; height: 160px; display: block; }
      #hud-minimap .bg { position: absolute; inset: 0; background: #0a0a0f; }
      #hud-minimap .road { stroke: #2a2a2a; stroke-width: 4; fill: none; }
      #hud-minimap .water { fill: #1a6f9e; opacity: 0.6; }
      #hud-minimap .collected { fill: #0ff; opacity: 0.8; }
      #hud-minimap .next-gate { fill: #f0f; opacity: 1; }
      #hud-minimap .car { fill: #ff0; marker-size: 6; }
      
      /* Toast */
      #hud-toast { position: fixed; top: 80px; left: 50%; transform: translateX(-50%); background: var(--accent-cyan); color: #0a0a0f; padding: 8px 16px; border-radius: 6px; font-size: 13px; pointer-events: none; box-shadow: 0 2px 8px rgba(0,0,0,0.3); transform: translateX(-50%) translateY(-20px); opacity: 0; transition: opacity 0.3s, transform 0.3s; }
      #hud-toast.visible { opacity: 1; transform: translateX(-50%) translateY(0px); }
      
      /* Quality selector overlay - hidden by default, appears on pill click or Q key */
      #hud-quality-overlay { position: fixed; top: 50%; left: 50%; transform: translate(-50%, -50px); background: var(--hud-panel); border: 1px solid var(--accent-cyan); border-radius: 8px; padding: 16px; min-width: 180px; z-index: 100; display: none; }
      #hud-quality-overlay.show { display: block; }
      #hud-quality-overlay .label { display: block; margin-bottom: 4px; font-size: 11px; color: var(--accent-cyan); }
      #hud-quality-overlay .buttons { display: flex; gap: 8px; }
      #hud-quality-overlay .button { background: none; border: 1px solid var(--accent-cyan); color: var(--accent-cyan); padding: 4px 8px; border-radius: 4px; font-size: 11px; cursor: pointer; }
      #hud-quality-overlay .button:hover { background: var(--accent-cyan); color: #0a0a0f; }
      
      /* Menu & pause overlays */
      #hud-menu, #hud-pause, #hud-mission-complete { position: fixed; inset: 0; background: rgba(0,0,0,0.6); backdrop-filter: blur(4px); display: none; align-items: center; justify-content: center; z-index: 50; }
      #hud-menu.show, #hud-pause.show, #hud-mission-complete.show { display: flex; }
      #hud-menu .title { font-size: 28px; color: #0ff; margin-bottom: 8px; }
      #hud-menu .subtitle { color: #aaa; margin-bottom: 24px; font-size: 13px; }
      #hud-menu .button { background: var(--accent-cyan); color: #0a0a0f; padding: 8px 16px; border: none; border-radius: 4px; font-size: 13px; cursor: margin: 4px; }
      #hud-menu .button:hover { background: #0aa; }
      #hud-pause .button, #hud-mission-complete .button { background: var(--accent-magenta); color: #0a0a0f; padding: 8px 16px; border: none; border-radius: 4px; font-size: 13px; cursor: pointer; margin: 4px; }
    `
  }

  _createElements() {
    // Top panel: mission + collectibles + quality pill + mute
    this.hudTop = document.createElement('div')
    this.hudTop.id = 'hud-top'
    this.hudTop.innerHTML = `
      <div id="hud-mission" class="label">Nexus Rush</div>
      <div id="hud-collect"><span class="icon"></span><span class="text">0/30</span></span></div>
      <div id="hud-quality" class="pill">High</div>
      <div id="hud-mute" title="Mute/Unmute">M</div>
    `
    this.hud.appendChild(this.hudTop)

    // Bottom panel: minimap + speed + boost
    this.hudBottom = document.createElement('div')
    this.hudBottom.id = 'hud-bottom'
    this.hudBottom.innerHTML = `
      <div id="hud-minimap" class="minimap"></div>
      <div>
        <span id="hud-speed">0</span> km/h
        <div id="hud-boost-bar">
          <div id="hud-boost-fill" style="width: 100%; height: 8px; background: #0ff;"></div>
        </div>
        <span id="hud-boost-num">1.0</span>
      </div>
    `
    this.hud.appendChild(this.hudBottom)

    // Minimap canvas
    this.minimapCanvas = document.createElement('canvas')
    this.minimapCanvas.width = 160
    this.minimapCanvas.height = 160
    this.hudMinimapInner = this.hudBottom.querySelector('#hud-minimap')
    this.hudMinimapInner.appendChild(this.minimapCanvas)
    this.minimapCtx = this.minimapCanvas.getContext('2d')

    // Toast container
    this.toast = document.createElement('div')
    this.toast.id = 'hud-toast'
    this.toast.innerText = ''
    document.body.appendChild(this.toast)

    // Menu overlay
    this.menu = document.createElement('div')
    this.menu.id = 'hud-menu'
    this.menu.innerHTML = `
      <div class="title">Nexus Drift</div>
      <div class="subtitle">Open Worlds Ahead</div>
      <button class="button" id="btn-start">Start</button>
      <button class="button" id="btn-quality">Quality</button>
      <button class="button" id="btn-mute">Mute</button>
    `
    document.body.appendChild(this.menu)

    // Pause overlay
    this.pauseOverlay = document.createElement('div')
    this.pauseOverlay.id = 'hud-pause'
    this.pauseOverlay.innerHTML = `
      <button class="button" id="btn-resume">Resume</button>
      <button class="button" id="btn-restart">Restart Mission</button>
      <button class="button" id="btn-quality2">Quality</button>
      <button class="button" id="btn-mute2">Mute</button>
    `
    document.body.appendChild(this.pauseOverlay)

    // Mission complete overlay
    this.missionComplete = document.createElement('div')
    this.missionComplete.id = 'hud-mission-complete'
    this.missionComplete.innerHTML = `
      <div>Mission Complete!</div>
      <div id="hud-best-time">Best: --</div>
      <div id="hud-collected-this-run">This run: 0/30</div>
      <button class="button" id="btn-retry">Retry</button>
      <button class="button" id="btn-free-roam">Free Roam</button>
    `
    document.body.appendChild(this.missionComplete)
  }

  // ---- Update methods called from main.js ----

  update(dt, timeOfDayFactor) {
    // Update collectible counter
    const collectEl = this.hudTop.querySelector('#hud-collect .text')
    if (collectEl) collectEl.innerText = `${this.objectives.collectedCount}/30`

    // Update mission panel
    const missionEl = this.hudTop.querySelector('#hud-mission')
    if (missionEl) {
      if (this.objectives.mission.active) {
        missionEl.innerHTML = `<span class="label">Nexus Rush</span><span class="gate">Gate ${this.objectives.mission.gateIndex}/8</span>`
        // Live timer
        const elapsed = performance.now() - this.objectives.mission.startTime
        const mins = Math.floor(elapsed / 60000)
        const secs = Math.floor((elapsed % 60000) / 1000)
        missionEl.innerHTML += ` <span style="color:#fff">±${mins}:${secs < 10 ? '0' : ''}${secs}</span>`
      } else {
        missionEl.innerHTML = '<span class="label">Nexus Rush</span>'
      }
    }

    // Update minimap
    this._renderMinimap()

    // Update speed + boost
    const speedEl = this.hudBottom.querySelector('#hud-speed')
    if (speedEl) speedEl.innerText = Math.round(this.vehicle.speedKmh)

    const boostFill = this.hudBottom.querySelector('#hud-boost-fill')
    const boostNum = this.hudBottom.querySelector('#hud-boost-num')
    if (boostFill && boostNum) {
      const pct = Math.max(0, Math.min(1, this.vehicle.boostMeter))
      boostFill.style.width = `${pct * 100}%`
      boostNum.innerText = pct.toFixed(1)
    }
  }

  _renderMinimap() {
    const ctx = this.minimapCtx
    ctx.fillStyle = '#0a0a0f'
    ctx.fillRect(0, 0, 160, 160)

    // Draw water region (west of waterlineX)
    ctx.fillStyle = '#1a6f9e'
    ctx.globalAlpha = 0.6
    ctx.fillRect(0, 0, -380 / this.world.bounds * 160, 160) // water region width scaled

    // Draw road grid (simplified: just major axes)
    ctx.strokeStyle = '#2a2a2a'
    ctx.lineWidth = 3
    ctx.globalAlpha = 1

    // Horizontal roads
    for (let gz = -560; gz <= 560; gz += 80) {
      const sx = 0, sy = gz / this.world.bounds * 80 + 80 // scale 80 units → screen pixels
      const ex = 160, ey = sy
      ctx.beginPath()
      ctx.moveTo(sx, sy)
      ctx.lineTo(ex, ey)
      ctx.stroke()
    }

    // Vertical roads
    for (let gx = -560; gx <= 560; gx += 80) {
      const sx = gx / this.world.bounds * 80 + 80, sy = 0
      const ex = sx, ey = 160
      ctx.beginPath()
      ctx.moveTo(sx, sy)
      ctx.lineTo(ex, ey)
      ctx.stroke()
    }

    // Draw collected orbs as cyan dots
    ctx.fillStyle = '#0ff'
    ctx.globalAlpha = 0.8
    // We'll approximate: count of collected vs remaining from objectives
    const total = this.objectives.totalCollectibles
    const collected = this.objectives.collectedCount
    // Spread dots randomly; simplified: just show count as text
    ctx.fillText(`Orbs: ${collected}/${total}`, 8, 20)

    // Next gate (gold)
    if (this.objectives.mission && this.objectives.mission.active && this.objectives.mission.gateIndex < this.objectives.gates.length) {
      const nextGate = this.objectives.gates[this.objectives.mission.gateIndex]
      if (nextGate) {
        const gx = nextGate.position.x / this.world.bounds * 80 + 80
        const gy = nextGate.position.z / this.world.bounds * 80 + 80
        ctx.fillStyle = '#f0f'
        ctx.globalAlpha = 1
        ctx.beginPath()
        ctx.arc(gx, gy, 6, 0, Math.PI * 2)
        ctx.fill()
      }
    }

    // Car position (triangle with heading)
    const carX = this.vehicle.pos.x / this.world.bounds * 80 + 80
    const carZ = this.vehicle.pos.z / this.world.bounds * 80 + 80
    ctx.fillStyle = '#ff0'
    ctx.globalAlpha = 1
    ctx.beginPath()
    ctx.moveTo(carX, carZ - 6)
    ctx.lineTo(carX - 6, carZ + 6)
    ctx.lineTo(carX + 6, carZ + 6)
    ctx.closePath()
    ctx.fill()

    // Reset alpha
    ctx.globalAlpha = 1
  }

  showMenu(show) {
    if (show) this.menu.classList.add('show')
    else this.menu.classList.remove('show')
  }

  showPauseOverlay(show) {
    this.pauseOverlay.classList.toggle('show', show)
  }

  showMissionComplete(bestMs, collectedThisRun, totalThisRun) {
    const bestEl = this.missionComplete.querySelector('#hud-best-time')
    if (bestEl) bestEl.innerText = bestMs ? `${Math.floor(bestMs / 1000)}:${(bestMs % 1000 < 100 ? '' : '')}${bestMs % 1000}` : '--'
    const collectedEl = this.missionComplete.querySelector('#hud-collected-this-run')
    if (collectedEl) collectedEl.innerText = `This run: ${collectedThisRun}/${totalThisRun}`
    this.missionComplete.classList.add('show')
  }

  updateQualityPill(newKey) {
    const pill = this.hudTop.querySelector('#hud-quality')
    if (pill) pill.innerText = newKey
  }

  setQualityPreset(key) {
    this.qualityPreset = key
    // Update the pill UI
    const pill = this.hudTop.querySelector('#hud-quality')
    if (pill) pill.innerText = key
  }

  setMuted(muted) {
    this.muted = muted
    // Update pill visual if needed
    const pill = this.hudTop.querySelector('#hud-quality')
    // Could add a mute icon overlay
  }

  showToast(message, duration = 2000) {
    this.toast.innerText = message
    this.toast.classList.add('visible')
    clearTimeout(this.toastTimer)
    this.toastTimer = setTimeout(() => {
      this.toast.classList.remove('visible')
    }, duration)
  }

  // Expose controls for main.js key listeners
  registerKeyListeners(input) {
    // Quality cycle via Q key — already handled in main.js calling onQualityCycle
    // Mute via M key
    const hudMute = this.hudBottom ? this.hudBottom.querySelector('#hud-mute') : null
    if (hudMute) {
      hudMute.addEventListener('click', () => {
        this.muted = !this.muted
        this.onMuteToggle(this.muted)
      })
    }
  }
}