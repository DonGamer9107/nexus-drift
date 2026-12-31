import * as THREE from 'three'
import { markCollected } from './save.js'

export class Objectives {
  constructor({ scene, world, onMissionComplete }) {
    this.scene = scene
    this.world = world
    this.onMissionComplete = onMissionComplete
    this.collectedCount = 0
    this.totalCollectibles = 30

    // 30 emissive cyan orbs
    this.orbs = []
    this.orbTotal = 30
    this.orbCollected = 0

    // Mission "Nexus Rush": 8 checkpoint torus gates
    this.mission = {
      active: false,
      gateIndex: 0,
      totalGates: 8,
      timerMs: 0,
      startTime: 0,
      passedGates: [],
      confettiActive: false
    }

    // Generate collectible orbs hand-scattered
    this._generateOrbs()

    // Generate mission gates (torus meshes, initially disabled)
    this._generateGates()

    // UI state
    this.missionUI = { visible: false }
  }

  _generateOrbs() {
    const orbsPerType = Math.floor(this.orbTotal / 3) // ~10 each of 3 styles
    const styles = ['icosahedron', 'sphere', 'tetrahedron']

    for (let i = 0; i < this.orbTotal; i++) {
      const style = styles[i % 3]
      const radius = i % 3 === 0 ? 0.4 : i % 3 === 1 ? 0.35 : 0.3

      // Position: scatter across city streets, coast road, hills
      // We'll use a simple random distribution within city bounds ±500, but avoid water/building zones
      let x, z, y
      let attempts = 0
      do {
        // Bias toward city areas (not too far out, not inside buildings)
        x = (Math.random() - 0.5) * 800 // -400..400
        z = (Math.random() - 0.5) * 800
        attempts++
      } while (Math.abs(x) < 100 && Math.abs(z) < 100 && attempts < 5) // avoid absolute center

      y = this.world._sampleTerrainHeight(x, z) + radius + 0.2

      // Orb mesh
      let mesh
      if (style === 'icosahedron') {
        const geo = new THREE.IcosahedronGeometry(radius, 0)
        mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
          color: 0xffffff,
          emissive: new THREE.Color('#00ffff'),
          emissiveIntensity: 1.5,
          roughness: 0.1,
          metalness: 0.0
        }))
      } else if (style === 'sphere') {
        mesh = new THREE.Mesh(
          new THREE.SphereGeometry(radius, 12, 12),
          new THREE.MeshStandardMaterial({
            color: 0xffffff,
            emissive: new THREE.Color('#00ffff'),
            emissiveIntensity: 1.5,
            roughness: 0.1,
            metalness: 0.0
          })
        )
      } else {
        // Tetrahedron
        const geo = new THREE.TetrahedronGeometry(radius)
        mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
          color: 0xffffff,
          emissive: new THREE.Color('#00ffff'),
          emissiveIntensity: 1.5,
          roughness: 0.1,
          metalness: 0.0
        }))
      }

      mesh.position.set(x, y, z)
      mesh.userData = { id: `orb_${i}`, x, z, y, collected: false }
      this.scene.add(mesh)
      this.orbs.push(mesh)
    }
  }

  _generateGates() {
    // 8 checkpoint torus gates placed along a route through city + coast
    // Route: start south of city, loop through grid, end at coast road
    const gateRoute = [
      // {x, z, description}
      { x: 0, z: 240, isStart: true },     // spawn area south road
      { x: 120, z: 160 },                   // grid intersection
      { x: 200, z: 80 },                    // near city edge
      { x: 150, z: 0 },                     // city center
      { x: 80, z: -80 },                    // west of center
      { x: 0, z: -160 },                    // far west
      { x: -120, z: -200 },                 // coast west
      { x: -200, z: -120 },                 // coast turn
    ]

    this.gates = []
    for (let i = 0; i < gateRoute.length; i++) {
      const gatePos = gateRoute[i]
      const radius = 4 // torus inner radius
      const tube = 1

      const geometry = new THREE.TorusGeometry(radius, tube, 16, 32, Math.PI / 2)
      // Rotate gate so it's vertical (XZ plane → Y up)
      geometry.rotateX(Math.PI / 2)
      geometry.rotateZ(Math.PI / 2) // face the direction of travel

      const material = new THREE.MeshStandardMaterial({
        color: 0xff00ff, // magenta
        emissive: new THREE.Color('#ff00ff'),
        emissiveIntensity: 1.2,
        transparent: true,
        opacity: 0.9
      })
      const mesh = new THREE.Mesh(geometry, material)
      mesh.position.set(gatePos.x, 2, gatePos.z) // y=2 so it's above ground
      mesh.userData = { gateIndex: i, passed: false, x: gatePos.x, z: gatePos.z }
      this.scene.add(mesh)
      this.gates.push(mesh)
    }

    // Set first gate as start
    if (this.gates.length > 0) {
      this.gates[0].userData.passed = true // spawn gate is "passed"
      this.mission.gateIndex = 0
    }
  }

  update(dt, carPos, honkEvents) {
    // 1. Update collectible orbs — check pickups
    const carPos2D = { x: carPos.x, z: carPos.z }
    for (const orb of this.orbs) {
      if (orb.userData.collected) continue
      const dist = Math.hypot(orb.position.x - carPos2D.x, orb.position.z - carPos2D.z)
      if (dist < 3.0) {
        // Pickup! Chime + toast + mark collected
        orb.userData.collected = true
        orb.visible = false // hide mesh, could also move off-screen
        this.collectedCount++
        this.orbCollected++
        // auto-save
        markCollected(orb.userData.id)
        // console.log('Orb collected:', orb.userData.id)
      }
    }

    // 2. Update mission gates — check car passage
    if (!this.mission.active) {
      // Mission starts when player passes first real gate (index 1, since 0 is spawn)
      // Actually we start mission immediately when game starts playing; but let's gate it
      // For now, start when car passes gate 1
      const gate1 = this.gates[1]
      if (gate1) {
        const distToGate1 = Math.hypot(carPos2D.x - gate1.position.x, carPos2D.z - gate1.position.z)
        if (distToGate1 < 8) {
          this.mission.active = true
          this.mission.startTime = performance.now()
          this.mission.gateIndex = 1
          // Optionally show mission UI
        }
      }
    } else {
      // Mission active: check gate progression
      // Player must pass gates in order
      const currentGateIdx = this.mission.gateIndex
      if (currentGateIdx < this.gates.length) {
        const currentGate = this.gates[currentGateIdx]
        if (currentGate) {
          const distToGate = Math.hypot(carPos2D.x - currentGate.position.x, carPos2D.z - currentGate.position.z)
          if (distToGate < 6 && !currentGate.userData.passed) {
            // Passed this gate!
            currentGate.userData.passed = true
            this.mission.passedGates.push(currentGateIdx)
            this.mission.gateIndex = currentGateIdx + 1

            // Update timer
            this.mission.timerMs = performance.now() - this.mission.startTime

            // Check if all 8 gates passed → mission complete
            if (this.mission.gateIndex >= this.gates.length) {
              this.mission.active = false
              const bestMs = this.mission.timerMs
              // Persist best time
              if (this.onMissionComplete) {
                this.onMissionComplete(bestMs)
              }
              // Confetti + HUD shown in main.js
            }
          }
        }
      }

      // Route: gates loop through city grid and along coast road
      // The route array already defines the order; we just check passage
    }
  }

  resetMission() {
    // Reset all gates to un-passed, reset timer, reset collected orbs? No, orbs persist
    this.mission = {
      active: false,
      gateIndex: 0,
      totalGates: 8,
      timerMs: 0,
      startTime: 0,
      passedGates: []
    }
    // Re-pass gate 0 (spawn)
    if (this.gates.length > 0) {
      this.gates[0].userData.passed = true
      this.mission.gateIndex = 0
    }
    this.collectedCount = 0 // actually orbs persist; reset only for this mission run
    // Actually collectedCount tracks total across session; keep it, just reset mission-specific
    this.mission.passedGates = []
  }
}