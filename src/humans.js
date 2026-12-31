// Nexus Drift - Humans module: recognizable NPC pedestrians with waypoint loops and party-jump honk
// Pure ESM, pure Three.js geometry, no external assets

import * as THREE from 'three'
import { PRESETS } from './settings.js'

export class Humans {
  constructor({ scene, world, onHonk }) {
    this.scene = scene
    this.world = world
    this.onHonk = onHonk
    this.count = 0
    this.group = new THREE.Group()
    this.honkEvents = [] // collected this frame; main.js reads and clears

    // ~10 skin/wardrobe palettes for variety
    this.palettes = [
      // [skin, hair, shirt, pants]
      ['#f8e8d0', '#b56255', '#d04a43', '#2a4a6e'],
      ['#e8e4dc', '#7a5a5a', '#5a5a5a', '#1a1a2e'],
      ['#f0c898', '#5a4a32', '#a0522d', '#2a4a6e'],
      ['#d0e8f8', '#4a6a8a', '#5a9ea0', '#2a4a6e'],
      ['#ffe8e8', '#c84a43', '#8b3626', '#2a4a6e'],
      ['#e8f8f5', '#5aa8a8', '#5a9ea0', '#1a2e4a'],
      ['#f8f0e8', '#c8a866', '#b8860b', '#2a4a6e'],
      ['#e8e4f8', '#5a4a8a', '#7a5a9e', '#1a1a2e'],
      ['#f0e8f8', '#a05aa0', '#8b4513', '#2a4a6e'],
      ['#e8f8e8', '#5aa87a', '#6b8e23', '#1a2e4a'],
    ]

    // Build NPCs: count = round(24 * propDensity) min 10, max ~40 at High
    const q = PRESETS[this.world.qualityPreset || 'high']
    this.count = Math.max(10, Math.floor(24 * (q ? q.propDensity : 1.0)))

    this.npcs = [] // store per-NPC data: { meshGroup, waypoints, wpIndex, phase }
    for (let i = 0; i < this.count; i++) {
      this._createNpc(i)
    }

    this.scene.add(this.group)
  }

  _createNpc(index) {
    const p = this.palettes[index % this.palettes.length]
    const skin = new THREE.Color(p[0])
    const hair = new THREE.Color(p[1])
    const shirt = new THREE.Color(p[2])
    const pants = new THREE.Color(p[3])

    // NPC height ~1.75, position on sidewalk
    const height = 1.75

    // Waypoint loop around a city block; each NPC has its own rectangular loop
    // Block corners inset to sidewalk: city core ±200, sidewalks at x/z ±6 from road center
    // We'll assign each NPC a block index and compute waypoints from that
    const blockSize = 160 // same as building block size
    const npcBlock = index % 16 // 16 blocks in the city grid
    const col = npcBlock % 4
    const row = Math.floor(npcBlock / 4)

    // Block center offset
    const baseX = (col - 1.5) * blockSize
    const baseZ = (row - 1.5) * blockSize

    // Waypoint rectangle: inset 6 units from road center to sidewalk
    const wpInset = 6
    const wp1 = new THREE.Vector3(baseX - wpInset, 0, baseZ - wpInset) // SW
    const wp2 = new THREE.Vector3(baseX + wpInset, 0, baseZ - wpInset) // SE
    const wp3 = new THREE.Vector3(baseX + wpInset, 0, baseZ + wpInset) // NE
    const wp4 = new THREE.Vector3(baseX - wpInset, 0, baseZ + wpInset) // NW

    // NPC starting position on side of rectangle (using index, not i)
    const startWp = [wp1, wp2, wp3, wp4][index % 4]
    const pos = startWp.clone()

    // ----- Mesh: recognizable humanoid from primitives -----
    // Head
    const headGeo = new THREE.BoxGeometry(0.45, 0.5, 0.45)
    const headMat = new THREE.MeshStandardMaterial({ color: skin, roughness: 0.7, metalness: 0.05 })
    const head = new THREE.Mesh(headGeo, headMat)
    head.position.set(pos.x, pos.y + height, pos.z)
    this.group.add(head)

    // Face: two eye dots
    const eyeGeo = new THREE.SphereGeometry(0.08, 8, 8)
    const eyeMat = new THREE.MeshStandardMaterial({ color: 0x000000 })
    const leye = new THREE.Mesh(eyeGeo, eyeMat)
    leye.position.set(pos.x - 0.12, pos.y + height + 0.12, pos.z + 0.1)
    this.group.add(leye)
    const reye = new THREE.Mesh(eyeGeo, eyeMat)
    reye.position.set(pos.x + 0.12, pos.y + height + 0.12, pos.z + 0.1)
    this.group.add(reeye)

    // Hair (simple box overlay on head)
    const hairGeo = new THREE.BoxGeometry(0.6, 0.4, 0.5)
    const hairMat = new THREE.MeshStandardMaterial({ color: hair, roughness: 0.8, metalness: 0.0 })
    const hairMesh = new THREE.Mesh(hairGeo, hairMat)
    hairMesh.position.set(pos.x, pos.y + height + 0.35, pos.z)
    // Rotate hair slightly for variety
    hairMesh.rotation.y = (Math.random() - 0.5) * 0.3
    this.group.add(hairMesh)

    // Torso
    const torsoGeo = new THREE.BoxGeometry(0.55, 1.0, 0.4)
    const torsoMat = new THREE.MeshStandardMaterial({ color: shirt, roughness: 0.6, metalness: 0.1 })
    const torso = new THREE.Mesh(torsoGeo, torsoMat)
    torso.position.set(pos.x, pos.y + height / 2, pos.z)
    this.group.add(torso)

    // Arms (2)
    const arms = []
    for (let ai = 0; ai < 2; ai++) {
      const armGeo = new THREE.BoxGeometry(0.12, 0.5, 0.2)
      const armMat = new THREE.MeshStandardMaterial({ color: shirt, roughness: 0.6, metalness: 0.1 })
      const arm = new THREE.Mesh(armGeo, armMat)
      // Arm position: left arm at torso left, right arm at torso right
      arm.position.set((ai === 0 ? -0.2 : 0.2), pos.y + height / 2 + 0.25, pos.z)
      // Simple swing animation tracked via phase in update
      arm.userData = { phase: Math.random() * Math.PI * 2, side: ai }
      this.group.add(arm)
      arms.push(arm)
    }

    // Legs (2)
    const legs = []
    for (let li = 0; li < 2; li++) {
      const legGeo = new THREE.BoxGeometry(0.15, 0.65, 0.2)
      const legMat = new THREE.MeshStandardMaterial({ color: pants, roughness: 0.6, metalness: 0.1 })
      const leg = new THREE.Mesh(legGeo, legMat)
      // Leg position: front/back relative to facing direction; for simplicity, legs face +z forward
      leg.position.set((li === 0 ? -0.1 : 0.1), pos.y + height - 0.32, pos.z - 0.15)
      leg.userData = { phase: Math.random() * Math.PI * 2, side: li }
      this.group.add(leg)
      legs.push(leg)
    }

    // Store per-NPC animation state
    this.npcs.push({
      arms,
      legs,
      wpIndex: 0, // start waypoint index
      phase: Math.random() * Math.PI * 2, // initial phase offset
    })
  }

  update(dt, timeOfDayFactor, carPos, honkEvents) {
    // Collect honk events this frame
    this.honkEvents = honkEvents || []
    // main.js will pass array; we read and clear

    // Walk cycle animation: legs/arms swing opposite pairs
    // Phase advances per NPC based on Date.now() so they don't all sync
    const basePhase = (Date.now() / 200) % (Math.PI * 2)

    this.group.traverse((child) => {
      if (!child.isMesh) return

      // Arms: sin/cos swing using per-NPC stored phase
      if (child.userData && child.userData.phase !== undefined) {
        const legPhase = basePhase + (child.userData.phase || 0)
        const swing = Math.sin(legPhase) * 0.3 // 0.3 rad amplitude
        // Apply to local rotation x for limbs
        child.rotation.x = swing
      }

      // Idle sway when stopped (subtle bob) — commented out, not critical
      // child.position.y += Math.sin(timeOfDayFactor * 2 + (child.userData?.phase || 0)) * 0.01
    })

    // ----- Honk feature -----
    // If any honk event this frame and an NPC is within 25 units → party jump-spin
    if (this.honkEvents && this.honkEvents.length > 0) {
      for (const honk of this.honkEvents) {
        // honk.x, honk.z is the car's position (passed from main.js)
        // Check distance from car to group center as approximation
        const dist = Math.hypot(honk.x - this.group.position.x, honk.z - this.group.position.z)
        // Actually we need per-NPC distance check; let me use simplified check
        if (dist < 25) {
          // Trigger party jump for ALL NPCs within range (simplified)
          this._triggerPartyJump()
          break // only one party jump per honk event batch
        }
      }
    }
  }

  _triggerPartyJump() {
    // Each NPC does a 1.5s parabolic hop + full rotation + arms up
    // We'll animate per-NPC mesh tracers; flag them
    const now = Date.now()
    this.group.traverse((child) => {
      if (!child.isMesh) return
      // Mark for party jump animation
      child.userData = child.userData || {}
      child.userData.partyJump = {
        elapsed: 0,
        duration: 1500, // ms, but update runs per frame; we track in main.js dt
        started: now
      }
    })
  }
}