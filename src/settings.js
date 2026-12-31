import * as THREE from 'three'

export const PRESETS = {
  high: {
    dpr: 2,
    shadowMapSize: 2048,
    bloom: true,
    propDensity: 1.0,
    fogFar: 900,
    anisotropy: 8,
    desc: 'High — full features, best quality'
  },
  medium: {
    dpr: 1.5,
    shadowMapSize: 1024,
    bloom: false,
    propDensity: 0.6,
    fogFar: 650,
    anisotropy: 4,
    desc: 'Medium — balanced performance'
  },
  low: {
    dpr: 1,
    shadowMapSize: 0, // disabled
    bloom: false,
    propDensity: 0.35,
    fogFar: 450,
    anisotropy: 1,
    desc: 'Low — fastest, minimal features'
  }
}

export const DEFAULT_QUALITY = 'high'

export const apply = (renderer, world, composer) => {
  const preset = PRESETS[world.qualityPreset || DEFAULT_QUALITY]

  // Pixel ratio clamp
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, preset.dpr))

  // Shadows
  renderer.shadowMap.enabled = preset.shadowMapEnabled !== false
  if (renderer.shadowMap.enabled) {
    renderer.shadowMap.type = THREE.PCFSoftShadowMap
    renderer.shadowMap.size = preset.shadowMapSize
  }

  // Fog — synced to sky preset
  const fogColor = new THREE.Color()
  if (world.timeOfDayFactor < 0.3) {
    // Night — dark navy
    fogColor.set('#0a0a17')
  } else if (world.timeOfDayFactor < 0.5) {
    // Dawn
    fogColor.set('#2a1a0a')
  } else if (world.timeOfDayFactor < 0.75) {
    // Day
    fogColor.set('#87ceeb')
  } else {
    // Dusk
    fogColor.set('#964B00')
  }
  world.scene.fog = new THREE.Fog(fogColor, 0, preset.fogFar)
  world.scene.background = fogColor

  // Instanced count clamping
  if (world.trees) {
    world.trees.count = Math.floor(world.maxTrees * preset.propDensity)
  }
  if (world.buildings) {
    world.buildings.count = Math.floor(world.maxBuildings * preset.propDensity)
  }
  if (world.rocks) {
    world.rocks.count = Math.floor(world.maxRocks * preset.propDensity)
  }

  // Bloom
  if (composer) {
    if (preset.bloom) {
      composer.effects[1].strength = 0.55
      composer.effects[1].radius = 0.6
      composer.effects[1].threshold = 0.85
    } else {
      composer.removePass(composer.effects[1])
    }
  }

  world.qualityPreset = preset.desc
}

export const cycleQuality = (renderer, world, composer) => {
  const keys = Object.keys(PRESETS)
  const currentIdx = keys.indexOf(world.qualityPreset || DEFAULT_QUALITY)
  const nextIdx = (currentIdx + 1) % keys.length
  const nextKey = keys[nextIdx]
  apply(renderer, world, composer)
  // toast notified by main.js
  return nextKey
}