/*
 * Nexus Drift - Open Worlds Ahead
 * Main bootstrap + animation loop
 * Pure ES module, single WebGLRenderer + single requestAnimationFrame
 */

import * as THREE from 'three'
import { load, save, markCollected, setBestTime, isCollected } from './save.js'
import { PRESETS, apply, cycleQuality, DEFAULT_QUALITY } from './settings.js'
import { KeyboardState } from './input.js'
import { World } from './world.js'
import { Vehicle } from './vehicle.js'
import { Humans } from './humans.js'
import { Objectives } from './objectives.js'
import { HUD } from './hud.js'
import { AudioEngine } from './audio.js'

// ----- Bootstrap -----

const canvas = document.getElementById('game-canvas')
const appDiv = document.getElementById('app')
const loadingDiv = document.getElementById('loading')

// Renderer
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
renderer.setSize(window.innerWidth, window.innerHeight)
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
renderer.outputColorSpace = THREE.SRGBColorSpace
renderer.toneMapping = THREE.ACESFilmicToneMapping
renderer.toneMappingExposure = 1.1
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFSoftShadowMap

// Scene + environment
const scene = new THREE.Scene()
scene.environment = new THREE.Color('#87ceeb') // solid sky color, no HDR loader

// Clock + time of day (0..1 cycle, full ~4 minutes)
const clock = new THREE.Clock()

// Game states
const GAME_STATE = { MENU: 'menu', PLAYING: 'playing', PAUSED: 'paused', MISSION_COMPLETE: 'missionComplete' }
let gameState = GAME_STATE.MENU

// ----- Modules (wired in dependency order) -----

// Save & settings (load from localStorage first)
const savedState = load()
const settings = {
  quality: savedState?.settings?.quality || DEFAULT_QUALITY,
  muted: savedState?.settings?.muted !== false, // default unmuted
  volume: savedState?.settings?.volume !== undefined ? savedState.settings.volume : 0.6,
  camMode: savedState?.settings?.camMode || 'chase'
}

// World — creates terrain, city, water, nature, sky, colliders
const world = new World({
  qualityPreset: settings.quality,
  scene,
  skyColorInit: '#87ceeb'
})
apply(renderer, world, null) // composer created inside main loop if needed

// Vehicle — starts parked in city south road
const vehicle = new Vehicle({
  pos: new THREE.Vector3(0, 0.42, 240), // facing north on south road
  yaw: Math.PI,
  scene,
  world,
  onMissionStart: () => { gameState = GAME_STATE.PLAYING }
})

// Humans (NPCs on sidewalks)
const humans = new Humans({
  scene,
  world,
  onHonk: (npc) => {
    // Silly feature: honk → nearby NPC does party jump-spin
    if (npc) npc.partyJump = true
  }
})

// Objectives — collectibles + mission gates
const objectives = new Objectives({
  scene,
  world,
  onMissionComplete: (bestMs) => {
    gameState = GAME_STATE.MISSION_COMPLETE
    // confetti + HUD update handled in HUD
  }
})

// Audio engine (init lazily on first user gesture)
const audio = new AudioEngine({
  volume: settings.volume,
  onMuteChange: (muted) => { settings.muted = muted }
})
audio.init().then(() => {
  // First user gesture done — audio ready
}).catch(e => console.warn('Audio init failed', e))

// HUD — DOM overlays, minimap, quality pill, toast system
const hud = new HUD({
  appDiv,
  scene,
  world,
  objectives,
  vehicle,
  onQualityCycle: () => {
    // Cycle quality preset live - set quality preset THEN apply
    const keys = Object.keys(PRESETS)
    const currentIdx = keys.indexOf(world.qualityPreset || DEFAULT_QUALITY)
    const nextIdx = (currentIdx + 1) % keys.length
    const nextKey = keys[nextIdx]
    world.qualityPreset = nextKey  // set preset first
    const q = PRESETS[nextKey]
    // Apply quality changes to renderer and world
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, q.dpr))
    renderer.shadowMap.enabled = q.shadowMapEnabled !== false
    if (renderer.shadowMap.enabled) {
      renderer.shadowMap.type = THREE.PCFSoftShadowMap
      renderer.shadowMap.size = q.shadowMapSize
    }
    // Fog synced to sky preset
    const fogColor = new THREE.Color()
    if (world.timeOfDayFactor < 0.3) {
      fogColor.set('#0a0a17')
    } else if (world.timeOfDayFactor < 0.5) {
      fogColor.set('#2a1a0a')
    } else if (world.timeOfDayFactor < 0.75) {
      fogColor.set('#87ceeb')
    } else {
      fogColor.set('#964B00')
    }
    world.scene.fog = new THREE.Fog(fogColor, 0, q.fogFar)
    world.scene.background = fogColor
    // Instanced count clamping
    if (world.trees) {
      world.trees.count = Math.floor(world.maxTrees * q.propDensity)
    }
    if (world.buildings) {
      world.buildings.count = Math.floor(world.maxBuildings * q.propDensity)
    }
    if (world.rocks) {
      world.rocks.count = Math.floor(world.maxRocks * q.propDensity)
    }
    // Update HUD pill
    hud.updateQualityPill(nextKey)
    // auto-save settings.quality
    settings.quality = nextKey
    save({ settings: { quality: settings.quality, muted: settings.muted, volume: settings.volume, camMode: settings.camMode } })
    return nextKey
  },
  onMuteToggle: (muted) => {
    settings.muted = muted
    audio.setMuted(muted)
    save({ settings: { quality: settings.quality, muted: settings.muted, volume: settings.volume, camMode: settings.camMode } })
  }
})

// ----- Input -----
const input = new KeyboardState()

// ----- Resize handling -----
window.addEventListener('resize', () => {
  const w = window.innerWidth
  const h = window.innerHeight
  renderer.setSize(w, h)
  world.camera.aspect = w / h
  world.camera.updateProjectionMatrix()
})

// ----- Game state management -----

const showMenu = () => {
  gameState = GAME_STATE.MENU
  loadingDiv.style.display = 'none'
  // Could add a start button UI later; for now Enter starts
}

const startGame = () => {
  if (gameState === GAME_STATE.MENU) {
    gameState = GAME_STATE.PLAYING
    loadingDiv.style.display = 'none'
    // Ensure audio is started by user gesture already handled
  }
}

const pauseGame = () => {
  gameState = GAME_STATE.PAUSED
  hud.showPauseOverlay(true)
}

const resumeGame = () => {
  gameState = GAME_STATE.PLAYING
  hud.showPauseOverlay(false)
}

// ----- Main animation loop -----

let composer = null // created on first high-quality frame
let lastTime = 0

const animate = (time) => {
  requestAnimationFrame(animate)

  const dt = Math.min(clock.getDelta(), 0.05) // clamp to max 50ms step

  // Flush input pressed events (one-shots)
  input.flushPressed()

  // Update time of day factor 0..1 (full cycle ~4 min = 240s)
  const totalSeconds = time / 1000
  const cycleSeconds = totalSeconds % 240
  const timeOfDayFactor = cycleSeconds / 240 // 0..1

  // ----- Module updates (in strict order) -----

  // 1. Input — flags already flushed; modules read them

  // 2. World (day/night, ambient updates)
  world.update(dt, timeOfDayFactor)

  // 3. Vehicle (physics, controls from input)
  vehicle.update(dt, input, world)

  // 4. Humans (AI, animations, honk reaction)
  humans.update(dt, timeOfDayFactor, vehicle.pos, input.honkPressed)

  // 5. Objectives (collectibles, mission gates, pickups)
  objectives.update(dt, vehicle.pos, input.honkPressed)

  // 6. HUD (DOM updates from module states)
  hud.update(dt, timeOfDayFactor)

  // 7. Audio (engine, events from vehicle/objectives)
  audio.update(dt, {
    speed: vehicle.speedKmh,
    boosting: vehicle.boosting,
    drifting: vehicle.drifting
  })

  // 8. Camera (chase or orbit, lerp)
  const cam = world.camera // referenced from world module
  if (settings.camMode === 'chase') {
    // Chase: follow car with offset + slight lead
    const targetPos = vehicle.pos.clone()
    targetPos.sub(vehicle.forward.clone().multiplyScalar(10))
    targetPos.y += 4.2
    cam.position.lerp(targetPos, 0.08)
    cam.lookAt(vehicle.pos.clone().add(vehicle.forward.clone().multiplyScalar(8)))
  } else {
    // Orbit: circular around car
    const orbitAngle = totalSeconds * 0.3
    const orbitRad = 14
    cam.position.set(
      Math.cos(orbitAngle) * orbitRad,
      6,
      Math.sin(orbitAngle) * orbitRad
    )
    cam.lookAt(vehicle.pos)
  }
  cam.updateProjectionMatrix()

  // 9. Render
  if (gameState === GAME_STATE.PLAYING) {
    // Render with plain renderer; quality presets handled via pixel ratio and feature toggles
    renderer.setPixelMode(1)
    renderer.render(scene, cam)
  }

  // 10. State-specific UI
  if (gameState === GAME_STATE.MENU) {
    // Show title / controls / start prompt
    hud.showMenu(true)
    // Enter key or any key was pressed this frame starts the game
    if (input.startPressed || input.flushPressed()) {
      startGame()
    }
  } else if (gameState === GAME_STATE.PLAYING) {
    // Handle gameplay keys
    // KeyR: reset vehicle position
    if (input.resetPressed) {
      vehicle.reset(vehicle.pos0, vehicle.yaw)
      objectives.resetMission()
      gameState = GAME_STATE.PLAYING
      hud.showMissionComplete(false)
    }
    // KeyT: advance time of day by 1 hour
    if (input.timePressed) {
      world.timeOfDayFactor = (world.timeOfDayFactor + 1/24) % 1
    }
    // KeyP: photo mode - hide UI, slow orbit camera
    if (input.cameraPressed) {
      settings.showPhotoMode = !settings.showPhotoMode
    }
  } else if (gameState === GAME_STATE.PAUSED) {
    hud.showPauseOverlay(true)
    if (input.pausePressed) resumeGame()
  } else if (gameState === GAME_STATE.MISSION_COMPLETE) {
    hud.showMissionComplete(vehicle.mission.bestMs, objectives.collectedCount, objectives.totalCollectibles)
    // R restarts mission, Free Roam returns to playing
    if (input.resetPressed) {
      objectives.resetMission()
      gameState = GAME_STATE.PLAYING
      hud.showMissionComplete(false)
    }
    if (input.startPressed) {
      // Free roam return
      gameState = GAME_STATE.PLAYING
      hud.showMissionComplete(false)
    }
  }
}

// Start the loop — but first, hide loading after a quick init
setTimeout(() => {
  loadingDiv.style.display = 'none'
  // Show menu immediately
  gameState = GAME_STATE.MENU
}, 500)

// Kick off
requestAnimationFrame(animate)

// ----- Global error guard -----
window.addEventListener('error', (e) => {
  console.error('Unhandled runtime error:', e)
  hud.showToast('Error: ' + (e.message || 'unknown'), 3000)
})