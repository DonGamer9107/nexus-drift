export class Vehicle {
  constructor({ pos, yaw, scene, world, onMissionStart }) {
    this.scene = scene
    this.world = world
    this.pos = pos.clone()
    this.yaw = yaw
    this.forward = new THREE.Vector3(0, 0, 1)
    this.right = new THREE.Vector3(1, 0, 0)

    // ----- Mesh (procedural sporty coupe) -----
    const bodyColor = new THREE.Color('#e0315b') // candy red / sporty

    // Low body
    const bodyGeo = new THREE.BoxGeometry(2.0, 0.55, 4.4)
    const bodyMat = new THREE.MeshStandardMaterial({ color: bodyColor, metalness: 0.65, roughness: 0.3 })
    this.body = new THREE.Mesh(bodyGeo, bodyMat)
    this.body.position.set(0, 0.275, 0)
    this.body.castShadow = true
    this.body.receiveShadow = true
    scene.add(this.body)

    // Cabin glass
    const cabinGeo = new THREE.BoxGeometry(1.6, 0.5, 3.2)
    const cabinMat = new THREE.MeshStandardMaterial({ color: 0x8f8faa, metalness: 0.9, roughness: 0.1, transparent: true, opacity: 0.6 })
    this.cabin = new THREE.Mesh(cabinGeo, cabinMat)
    this.cabin.position.set(0.4, 0.45, -0.2)
    scene.add(this.cabin)

    // Wheels
    const wheelRadius = 0.42
    const wheelWidth = 0.5
    const wheelGeo = new THREE.CylinderGeometry(wheelRadius, wheelRadius, wheelWidth, 24)
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x252526, roughness: 0.8, metalness: 0.2 })
    this.wheels = []
    // Front-left, front-right, rear-left, rear-right
    const wheelPositions = [
      new THREE.Vector3(0.8, 0.225, 1.4),  // front-left
      new THREE.Vector3(-0.8, 0.225, 1.4), // front-right
      new THREE.Vector3(0.8, 0.225, -1.8), // rear-left
      new THREE.Vector3(-0.8, 0.225, -1.8)  // rear-right
    ]
    this.wheelMeshes = []
    for (let i = 0; i < 4; i++) {
      const wh = new THREE.Mesh(wheelGeo, wheelMat.clone())
      wh.position.copy(wheelPositions[i])
      wh.rotation.z = Math.PI / 2 // wheels turn in XZ plane
      wh.castShadow = true
      wh.receiveShadow = true
      this.wheelMeshes.push(wh)
      scene.add(wh)
    }

    // Spoiler
    const spoilerGeo = new THREE.BoxGeometry(0.8, 0.4, 0.6)
    const spoilerMat = new THREE.MeshStandardMaterial({ color: bodyColor, metalness: 0.8, roughness: 0.2 })
    this.spoiler = new THREE.Mesh(spoilerGeo, spoilerMat)
    this.spoiler.position.set(0, 0.75, -1.6)
    scene.add(this.spoiler)

    // Exhaust tips (2)
    const exhaustGeo = new THREE.BoxGeometry(0.3, 0.3, 0.8)
    const exhaustMat = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, emissive: new THREE.Color('#1a1a1a'), emissiveIntensity: 0.3 })
    this.exhausts = []
    for (let ix = 0; ix < 2; ix++) {
      const ex = new THREE.Mesh(exhaustGeo, exhaustMat.clone())
      ex.position.set((ix === 0 ? 0.6 : -0.6), 0.45, -2.0)
      ex.rotation.z = Math.PI / 6
      ex.castShadow = true
      scene.add(ex)
      this.exhausts.push(ex)
    }

    // Headlights (2) — emissive white spots with SpotLights
    const headlightGeo = new THREE.BoxGeometry(0.3, 0.3, 0.2)
    const headlightMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: new THREE.Color('#ffffff'), emissiveIntensity: 0.5 })
    this.headlightMeshes = []
    for (let i = 0; i < 2; i++) {
      const hl = new THREE.Mesh(headlightGeo, headlightMat.clone())
      hl.position.set((i === 0 ? 0.7 : -0.7), 0.4, 1.9)
      hl.castShadow = true
      scene.add(hl)
      // Spotlight attached to headlight mesh
      const hlLight = new THREE.SpotLight(0xffffff, 8, 20, Math.PI / 6, 0.5, 1)
      hlLight.position.copy(hl.position)
      hlLight.target = this.body
      hlLight.castShadow = false
      scene.add(hlLight)
      this.headlightMeshes.push({ mesh: hl, light: hlLight })
    }

    // Taillight boxes (red emissive, intensify on brake)
    const tlGeo = new THREE.BoxGeometry(0.3, 0.3, 0.2)
    const tlMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: new THREE.Color('#ff0000'), emissiveIntensity: 0.1 })
    this.taillightMeshes = []
    for (let i = 0; i < 2; i++) {
      const tl = new THREE.Mesh(tlGeo, tlMat.clone())
      tl.position.set((i === 0 ? 0.6 : -0.6), 0.45, -2.2)
      tl.castShadow = false
      scene.add(tl)
      this.taillightMeshes.push(tl)
    }

    // Cyan underglow strip (silly/cool feature) — full-width strip under body
    const underglowGeo = new THREE.BoxGeometry(2.2, 0.1, 4.8)
    const underglowMat = new THREE.MeshStandardMaterial({ color: 0x00ffff, emissive: new THREE.Color('#00ffff'), emissiveIntensity: 0.15 })
    this.underglow = new THREE.Mesh(underglowGeo, underglowMat)
    this.underglow.position.set(0, 0.05, 0)
    this.underglow.visible = false // start hidden, appear when boosting
    scene.add(this.underglow)

    // ----- Arcade physics -----
    // State
    this.acceleration = 0 // -1..1 from input throttle/brake
    this.steer = 0 // -1..1 from input steer
    this.handbrake = false
    this.boosting = false
    this.boostMeter = 1.0 // 0..1, drains when boosting, regenerates slowly
    this.drifting = false
    this.lateralVelocity = 0 // tracks for drift detection

    // Car dimensions for physics
    this.wheelBase = 2.6
    this.trackWidth = 1.6
    this.maxSpeed = 46 // units per second → ~165 km/h display
    this.accelRate = 18  // units/s² when throttle
    this.brakeRate = 30  // units/s² when braking
    this.reverseMax = -12 // max reverse speed
    this.steerRate = 0.55 // max steer angle in radians
    this.steerAheadRate = 0.18 // decreases with speed
    this.grip = 1.0 // 0..1, handbrake drops to 0.35

    // Position & orientation
    this.reset(pos, yaw)

    // Skid marks pool (200 max, ring buffer)
    this.skidMarks = []
    this.skidNext = 0
    for (let i = 0; i < 200; i++) this.skidMarks.push({ alive: false })
    this.skidActiveCount = 0

    // Boost bar UI state (just the meter, main.js reads speedKmh etc.)
    this.speedKmh = 0
    this.pos0 = this.pos.clone() // for reset

    // Mission gate tracking
    this.mission = { gateIndex: 0, totalGates: 8, timerMs: 0, startTime: 0, passedGates: [] }

    // Audio references (set externally by audio module if needed)
    this.engineSound = null
    this.boostSound = null
  }

  reset(pos, yaw) {
    this.pos.copy(pos)
    this.yaw = yaw
    this.forward.set(Math.cos(this.yaw), 0, Math.sin(this.yaw))
    this.right.set(Math.sin(this.yaw), 0, -Math.cos(this.yaw)) // 90° CCW from forward
    this.body.position.copy(this.pos)
    this.body.rotation.y = this.yaw
    this.forward.copy(this.body.getWorldDirection(new THREE.Vector3())) // sync
    this.steer = 0
    this.handbrake = false
    this.boosting = false
    this.boostMeter = 1.0
    this.drifting = false
    this.lateralVelocity = 0
    this.speedKmh = 0
    this.mission = { gateIndex: 0, totalGates: 8, timerMs: 0, startTime: 0, passedGates: [] }
    // Reset wheel rotations to 0
    this.wheelMeshes.forEach(w => { w.rotation.x = 0 })
  }

  update(dt, input, world) {
    // ----- Input -----
    this.acceleration = input.throttle // 1 = forward, -1 = backward/brake partially
    this.steer = input.steer // 1 = right, -1 = left
    this.handbrake = input.handbrake

    // ----- Acceleration / braking -----
    let accelCmd = 0
    if (this.acceleration > 0) {
      // Throttle
      if (!this.boosting) {
        accelCmd = this.accelRate
      } else {
        // Boosting: accel ×2.2 but drain boost meter
        accelCmd = this.accelRate * 2.2
        this.boostMeter = Math.max(0, this.boostMeter - (dt / 3.5)) // drains ~1 in 3.5s
        if (this.boostMeter <= 0) {
          this.boosting = false // auto-cut when empty
          this.accelCmd = this.accelRate // revert to normal
        }
      }
    } else if (this.acceleration < 0) {
      // Braking (or reverse if already moving backward)
      if (this.speedKmh > 0) {
        accelCmd = -this.brakeRate
      } else {
        accelCmd = this.reverseMax // reverse if backward
      }
    }

    // ----- Boost toggle -----
    if (input.boost && !this.boosting && this.boostMeter > 0.1) {
      this.boosting = true
    } else if (!input.boost) {
      // Regenerate boost slowly when not boosting
      this.boostMeter = Math.min(1.0, this.boostMeter + (dt / 15)) // full in ~15s
    }

    // ----- Steering -----
    // Target steer angle depends on speed: faster = less turnable
    const maxSteer = this.steerRate * Math.max(0.3, 1 - (this.speedKmh / this.maxSpeed) * 0.8)
    const targetSteer = maxSteer * this.steer

    // Apply steering with damping; handbrake amplifies
    let effectiveSteer = targetSteer
    if (this.handbrake) {
      effectiveSteer *= 1.8 // amplify yaw rate
      this.grip = 0.35 // reduced grip
    } else {
      this.grip = 1.0 // full grip when not handbraking
    }

    // Yaw rate = (speed / wheelBase) * tan(steer) * grip
    // Clamp steer to reasonable range to avoid tan(π/2) issues
    const safeSteer = Math.max(-Math.PI / 2 + 0.01, Math.min(Math.PI / 2 - 0.01, targetSteer))
    const yawRate = (this.speedKmh / 3.6) / this.wheelBase * Math.tan(safeSteer) * this.grip // speed m/s = km/h / 3.6

    // ----- Apply forward acceleration to speed -----
    this.speedKmh = Math.max(0, this.speedKmh + accelCmd * dt * 3.6 / 10) // rough conversion: units/s → km/h display
    // More precisely: if our units are meters, speed in m/s = accelRate * dt, then km/h = m/s * 3.6
    // Let's redo: speedMps += accelCmd * dt (where accelCmd is m/s²)
    // But we defined accelRate = 18 units/s²; if units are ~meters, then:
    let speedMps = this.speedKmh / 3.6
    const deltaMps = accelCmd * dt // m/s change
    speedMps += deltaMps
    this.speedKmh = Math.max(0, speedMps * 3.6)
    // Clamp max speed
    this.speedKmh = Math.min(this.speedKmh, this.maxSpeed)

    // ----- Apply yaw to orientation -----
    this.yaw += yawRate * dt
    this.forward.set(Math.cos(this.yaw), 0, Math.sin(this.yaw))
    this.right.set(Math.sin(this.yaw), 0, -Math.cos(this.yaw))
    this.body.rotation.y = this.yaw
    this.pos.x += Math.sin(this.yaw) * yawRate * dt * 0.5 // tiny positional correction
    this.pos.z += Math.cos(this.yaw) * yawRate * dt * 0.5

    // ----- Ground contact: terrain height sampling -----
    // Sample terrain at front, back, left, right corners for pitch/roll
    const frontPos = this.pos.clone().add(this.forward.clone().multiplyScalar(1.0))
    const backPos = this.pos.clone().add(this.forward.clone().multiplyScalar(-1.0))
    const leftPos = this.pos.clone().add(this.right.clone().multiplyScalar(-0.8))
    const rightPos = this.pos.clone().add(this.right.clone().multiplyScalar(0.8))

    const hFront = world._sampleTerrainHeight(frontPos.x, frontPos.z)
    const hBack = world._sampleTerrainHeight(backPos.x, backPos.z)
    const hLeft = world._sampleTerrainHeight(leftPos.x, leftPos.z)
    const hRight = world._sampleTerrainHeight(rightPos.x, rightPos.z)

    // Average ground height at car center
    const hCenter = world._sampleTerrainHeight(this.pos.x, this.pos.z)
    const groundY = hCenter + 0.42 // wheel radius embedded

    // Pitch/roll from height differences
    const pitch = (hFront - hBack) / 4.0 // radians, gentle
    const roll = (hLeft - hRight) / 4.0
    this.body.position.y = groundY + Math.sin(pitch) * 0.1 + Math.cos(pitch) * Math.cos(roll) * 0.05
    this.body.rotation.x = pitch * 0.3
    this.body.rotation.z = roll * 0.3

    // ----- Wheel spin update -----
    const wheelSpeed = Math.abs(this.speedKmh) / 3.6 * 2 * Math.PI * 0.42 / (1/30) // rad/s from speed; approximate
    const spin = Math.abs(this.speedKmh) > 5 ? (this.speedKmh / 30) % (Math.PI * 2) : 0 // simple approximation
    this.wheelMeshes.forEach(w => { w.rotation.x = spin * (w === this.wheelMeshes[0] || w === this.wheelMeshes[2] ? 1 : -1) })

    // ----- Drift detection -----
    // If lateral velocity is high AND handbrake engaged → drifting
    // speedMps computed above (line 235)
    const lateralMag = Math.abs((this.speedKmh / 3.6) * Math.sin(safeSteer)) // rough lateral component
    if (this.handbrake && lateralMag > 3 && !this.drifting) {
      this.drifting = true
      // spawn skid mark
      this._spawnSkidMark('rear-left')
      this._spawnSkidMark('rear-right')
    } else if (!this.handbrake && this.drifting && lateralMag < 1.5) {
      // Released handbrake, straightening out
      this.drifting = false
    }

    // ----- Skid mark pooling -----
    // Also spawn on hard braking (throttle < 0 and speed high)
    if (this.acceleration < -0.5 && this.speedKmh > 30 && Math.random() > 0.85) {
      this._spawnSkidMark('front')
    }

    // ----- Collision with buildings -----
    this._resolveCollisions(world)

    // ----- West water line drag -----
    if (this.pos.x < world.waterlineX - 20) {
      // Heavy drag in splash zone
      this.speedKmh = Math.max(0, this.speedKmh * (1 - dt * 3))
    }

    // ----- Update visuals -----
    // Underglow visibility tied to boost
    this.underglow.visible = this.boosting
    // Taillight emissive intensity on brake
    const brakeIntensity = Math.abs(this.acceleration) > 0.3 ? 0.6 : 0.1
    this.taillightMeshes.forEach(tl => { tl.material.emissiveIntensity = brakeIntensity })

    // Headlight intensity maybe varies with speed? optional
    this.headlightMeshes.forEach(hl => {
      hl.light.intensity = this.boosting ? 12 : 8
    })
  }

  _spawnSkidMark(posTag) {
    const now = Date.now()
    if (now - this.skidNext < 50) return // debounce
    this.skidNext = now

    const mark = this.skidMarks.find(m => !m.alive)
    if (!mark) return // pool exhausted

    mark.alive = true
    mark.age = 0
    mark.maxAge = 120 // frames at 60fps = 2s
    mark.color = posTag.includes('front') ? 0x999999 : 0x444444 // slightly different

    // Position: roughly under rear wheels when drifting, under car center when braking
    let wx, wz
    if (posTag.includes('rear')) {
      wx = this.pos.x
      wz = this.pos.z
    } else {
      wx = this.pos.x
      wz = this.pos.z
    }
    mark.pos = { x: wx, z: wz }
    mark.s = 1.5 // size
    mark.alpha = 1
    this.skidActiveCount++
  }

  _resolveCollisions(world) {
    // Car as circle r=1.6 vs building AABBs
    const carRadius = 1.6
    const carCenter = { x: this.pos.x, z: this.pos.z }

    for (const bb of world.buildingAABBs) {
      // Closest point on AABB to car center
      const closestX = Math.max(bb.minX, Math.min(carCenter.x, bb.maxX))
      const closestZ = Math.max(bb.minZ, Math.min(carCenter.z, bb.maxZ))
      const distX = carCenter.x - closestX
      const distZ = carCenter.z - closestZ
      const distSq = distX * distX + distZ * distZ

      if (distSq < carRadius * carRadius) {
        // Penetration — push out along normal
        const normalLen = Math.sqrt(distSq) || 1
        const nx = distX / normalLen
        const nz = distZ / normalLen

        // Push car out
        this.pos.x += nx * (carRadius - Math.sqrt(distSq) + 0.1)
        this.pos.z += nz * (carRadius - Math.sqrt(distSq) + 0.1)

        // Kill inward velocity ×0.75 bounce
        const dot = -this.acceleration * nx - this.steer * nz // rough dot of velocity with normal
        const bounce = 0.75
        // Apply velocity kill
        // We'll just damp the speed somewhat
        this.speedKmh = Math.max(0, this.speedKmh * (1 - dt * 2))
      }
    }

    // Rocks circles
    if (world.rockColliders) {
      for (const rc of world.rockColliders) {
        const dx = carCenter.x - rc.x
        const dz = carCenter.z - rc.z
        const dsq = dx * dx + dz * dz
        if (dsq < (carRadius + rc.r) * (carRadius + rc.r)) {
          // Penetration — push out
          const nl = Math.sqrt(dsq) || 1
          const nx = dx / nl
          const nz = dz / nl
          this.pos.x += nx * (carRadius + rc.r - nl + 0.1)
          this.pos.z += nz * (carRadius + rc.r - nl + 0.1)
          this.speedKmh = Math.max(0, this.speedKmh * 0.8)
        }
      }
    }

    // Soft boundary at |x|,|z| > 570
    const bound = world.bounds
    if (Math.abs(this.pos.x) > bound || Math.abs(this.pos.z) > bound) {
      // Slow down and nudge back
      this.speedKmh = Math.max(0, this.speedKmh * 0.5)
      const excess = Math.max(0, Math.abs(this.pos.x) - bound)
      this.pos.x -= Math.sign(this.pos.x) * excess * 0.5
      this.pos.z -= Math.sign(this.pos.z) * excess * 0.5
    }
  }
}
