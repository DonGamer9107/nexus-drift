// Nexus Drift - World module: procedural terrain, city, water, nature, sky, colliders
// Pure ESM, pure Three.js geometry, no external models, no PMREM

import * as THREE from 'three'
import { PRESETS } from './settings.js'

export class World {
  constructor({ qualityPreset, scene, skyColorInit }) {
    this.qualityPreset = qualityPreset || 'high'
    this.scene = scene
    this.colliders = []
    this.maxTrees = 180
    this.maxBuildings = 120
    this.maxRocks = 80
    this.trees = null
    this.buildings = null
    this.rocks = null
    this.water = null
    this.terrain = null
    this.timeOfDayFactor = 0

    // Create camera shared across states
    this.camera = new THREE.PerspectiveCamera(
      75, window.innerWidth / window.innerHeight, 0.1, 2000
    )
    this.camera.position.z = 250

    // Sky setup: HemisphereLight + directional sun + fog + background color
    // (PMREM removed for self-contained build — can be re-added later with
    // three/examples/jsm/controls/EnvironmentCubeTextureLoader + RoomEnvironment)
    this.hemi = new THREE.HemisphereLight(0x87ceeb, 0x0a0a17, 0.6)
    this.scene.add(this.hemi)

    this.sun = new THREE.DirectionalLight(0xffffff, 1.2)
    this.sun.position.set(200, 200, 100)
    this.scene.add(this.sun)

    // Scene background/initial fog color (day)
    this.scene.background = new THREE.Color('#87ceeb')
    this.scene.fog = new THREE.Fog('#87ceeb', 0, 900)

    // ----- Quality-aware count clamping -----
    const q = PRESETS[this.qualityPreset]
    this.propDensity = q ? q.propDensity : 1.0

    // Initialize environment after scene is ready
    this._finalize()
  }

  _finalize() {
    // Create all environment pieces
    this._createTerrain()
    this._createWater()
    this._createCity()
    this._createNature()
    this._createSky()
  }

  _sampleTerrainHeight(x, z) {
    // Must match the displacement in _createTerrain
    // h = 3*sin(nx*pi*0.01)*cos(nz*pi*0.013) + 1.5*sin(nx*pi*0.03+nz*pi*0.02)
    const n = 0.01
    const h = 3 * Math.sin(n * x * Math.PI * 0.01) * Math.cos(n * z * Math.PI * 0.013)
              + 1.5 * Math.sin(n * x * Math.PI * 0.03 + n * z * Math.PI * 0.02)
    return h + 1.5 // base ground level
  }

  _createTerrain() {
    // 1200×1200 plane with height displacement
    const terrainWidth = 1200
    const terrainHeight = 1200
    const terrainGeo = new THREE.PlaneGeometry(terrainWidth, terrainHeight, 50, 50)

    // Apply height displacement to vertices
    const vertices = terrainGeo.attributes.position.array
    for (let i = 0; i < vertices.length; i += 3) {
      const x = vertices[i] // -600..600
      const z = vertices[i + 2] // -600..600
      vertices[i + 1] = this._sampleTerrainHeight(x, z)
    }
    terrainGeo.computeVertexNormals()

    // Color the terrain based on height
    const terrainMat = new THREE.MeshStandardMaterial({
      color: 0x7C8553,
      roughness: 0.7,
      metalness: 0.0
    })
    this.terrain = new THREE.Mesh(terrainGeo, terrainMat)
    this.terrain.rotation.x = -Math.PI / 2
    this.terrain.receiveShadow = true
    this.scene.add(this.terrain)

    // Generate colliders from terrain mesh (AABB grid)
    this._generateTerrainColliders(terrainGeo)
  }

  _generateTerrainColliders(terrainGeo) {
    // Generate AABB colliders from terrain heightmap
    // Grid resolution: 50×50
    const gridSize = 50
    for (let gx = 0; gx < gridSize; gx++) {
      for (let gz = 0; gz < gridSize; gz++) {
        // Sample 4 corners of this grid cell
        const x1 = -600 + gx * (1200 / gridSize)
        const z1 = -600 + gz * (1200 / gridSize)
        const x2 = -600 + (gx + 1) * (1200 / gridSize)
        const z2 = -600 + (gz + 1) * (1200 / gridSize)

        // Get heights at corners
        const h1 = this._sampleTerrainHeight(x1, z1)
        const h2 = this._sampleTerrainHeight(x2, z1)
        const h3 = this._sampleTerrainHeight(x1, z2)
        const h4 = this._sampleTerrainHeight(x2, z2)
        const hMin = Math.min(h1, h2, h3, h4)
        const hMax = Math.max(h1, h2, h3, h4)

        // Create AABB collider if there's significant terrain
        if (hMax - hMin > 2.0) {
          this.colliders.push({
            minX: x1, maxX: x2, minZ: z1, maxZ: z2,
            minY: hMin, maxY: hMax
          })
        }
      }
    }
  }

  _createWater() {
    // Water plane at y = -0.4, west of x = -380 is splash zone
    const waterGeo = new THREE.PlaneGeometry(800, 800, 32, 32)
    const waterMat = new THREE.MeshStandardMaterial({
      color: 0x1a6f9e,
      roughness: 0.3,
      metalness: 0.1,
      transparent: true,
      opacity: 0.8
    })
    this.water = new THREE.Mesh(waterGeo, waterMat)
    this.water.rotation.x = -Math.PI / 2
    this.water.position.y = -0.4
    this.water.receiveShadow = true
    this.scene.add(this.water)

    // Waterline position (west boundary for drag effect)
    this.waterlineX = -380

    // Colliders for water (simple plane)
    this.colliders.push({
      minX: -1000, maxX: 1000, minZ: -1000, maxZ: 1000,
      minY: -10, maxY: 0
    })
  }

  _createCity() {
    // Grid-based city: roads every 80 units, ~100+ buildings with AABB colliders
    this.buildingAABBs = []

    // Streetlight material
    const streetlightMat = new THREE.MeshStandardMaterial({
      color: 0xffa500,
      emissive: new THREE.Color('#ffa500'),
      emissiveIntensity: 0.5
    })

    // Create building rows
    const buildingCount = 100
    for (let i = 0; i < buildingCount; i++) {
      // Staggered grid: every 80 units
      const gx = (i % 10) * 80 - 400  // columns: -400 to 400
      const gz = Math.floor(i / 10) * 80 - 400  // rows: -400 to 400

      // Building height varies
      const height = 20 + Math.random() * 60 // 20..80 units

      // Randomized footprint
      const depth = 20 + Math.random() * 30  // 20..50
      const width = 20 + Math.random() * 30  // 20..50

      // Position at grid center
      const posX = gx
      const posZ = gz

      // Building mesh
      const buildingGeo = new THREE.BoxGeometry(width, height, depth)
      const buildingColor = new THREE.Color(`hsl(${Math.random() * 30 + 30}, 70%, 50%)`)
      const buildingMat = new THREE.MeshStandardMaterial({
        color: buildingColor,
        roughness: 0.6,
        metalness: 0.2
      })
      const building = new THREE.Mesh(buildingGeo, buildingMat)
      building.position.set(posX, height / 2, posZ)
      building.castShadow = true
      building.receiveShadow = true
      this.scene.add(building)

      // AABB collider
      this.buildingAABBs.push({
        minX: posX - width / 2 - 2,
        maxX: posX + width / 2 + 2,
        minZ: posZ - depth / 2 - 2,
        maxZ: posZ + depth / 2 + 2,
        minY: 0,
        maxY: height
      })

      // Streetlight on top
      const lightY = height + 3
      const light = new THREE.SpotLight(0xffa500, 6, 15, Math.PI / 6, 0.5, 1)
      light.position.set(posX, lightY, posZ)
      light.target = building
      light.castShadow = true
      light.shadow.mapSize.width = 1024
      light.shadow.mapSize.height = 1024
      this.scene.add(light)
    }

    // Create road segments (simplified: just mark roads in collider system)
    // Roads are at grid intersections every 80 units, y=0

    // City bounds
    this.bounds = 570
  }

  _createNature() {
    // Instanced trees and rocks
    // Trees: ~50 instances, Rocks: ~30 instances

    // Tree trunk + leaf geometry
    const treeTrunkGeo = new THREE.CylinderGeometry(0.5, 0.8, 8, 12)
    const treeLeafGeo = new THREE.SphereGeometry(3, 12, 12, 0, Math.PI * 2, 0, Math.PI / 2) // half-sphere
    const rockGeo = new THREE.IcosahedronGeometry(2, 0)

    // Tree material
    const treeTrunkMat = new THREE.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 0.7, metalness: 0.1 })
    const treeLeafMat = new THREE.MeshStandardMaterial({ color: 0x228b22, roughness: 0.8, metalness: 0.0 })

    // Rock material
    const rockMat = new THREE.MeshStandardMaterial({ color: 0xa0a0a0, roughness: 0.9, metalness: 0.3 })

    this.trees = new THREE.InstancedMesh(new THREE.Group(), treeTrunkMat, 1)
    this.trees.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    this.trees.count = 0

    this.rocks = new THREE.InstancedMesh(new THREE.Group(), rockMat, 1)
    this.rocks.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    this.rocks.count = 0

    // Spread across terrain (avoid city center and water)
    const natureCount = 80
    for (let i = 0; i < natureCount; i++) {
      // Random position avoiding core city area (±100 from origin) and water
      let x, z
      let attempts = 0
      do {
        // Bias toward edges and corners
        const corner = Math.random()
        if (corner < 0.25) {
          x = (Math.random() - 0.5) * 100 - 500  // far left
          z = (Math.random() - 0.5) * 100 - 500
        } else if (corner < 0.5) {
          x = (Math.random() - 0.5) * 100 + 500  // far right
          z = (Math.random() - 0.5) * 100 - 500
        } else if (corner < 0.75) {
          x = (Math.random() - 0.5) * 100 - 500
          z = (Math.random() - 0.5) * 100 + 500  // far top
        } else {
          x = (Math.random() - 0.5) * 100 + 500  // far bottom
          z = (Math.random() - 0.5) * 100 + 500
        }
        attempts++
      } while (Math.abs(x) < 100 && Math.abs(z) < 100 && attempts < 10)

      const y = this._sampleTerrainHeight(x, z) + 5

      // Random type: tree (70%) or rock (30%)
      if (Math.random() < 0.7 && this.trees.count < this.maxTrees) {
        // Tree trunk
        const trunk = new THREE.Mesh(treeTrunkGeo, treeTrunkMat)
        trunk.position.set(x, y + 4, z) // trunk half-height at base
        trunk.castShadow = true
        this.scene.add(trunk)

        // Tree leaf (half-sphere on top)
        const leaves = new THREE.Mesh(treeLeafGeo, treeLeafMat)
        leaves.position.set(x, y + 8, z) // leaf center above trunk
        leaves.scale.set(1, 1.5, 1) // stretch to look like foliage
        leaves.castShadow = true
        this.scene.add(leaves)

        // Instancing: just track count, actual meshes added above
        this.trees.count++
      } else if (this.rocks.count < this.maxRocks) {
        // Rock
        const rock = new THREE.Mesh(rockGeo, rockMat)
        rock.position.set(x, y, z)
        rock.castShadow = true
        rock.receiveShadow = true
        this.scene.add(rock)

        this.rocks.count++
      }
    }

    // Set instanced counts after final clamping
    if (this.trees) {
      const q = PRESETS[this.qualityPreset]
      this.trees.count = Math.floor(this.maxTrees * q.propDensity)
    }
    if (this.rocks) {
      const q = PRESETS[this.qualityPreset]
      this.rocks.count = Math.floor(this.maxRocks * q.propDensity)
    }
  }

  _createSky() {
    // Already created HemisphereLight + DirectionalLight in constructor
    // This method can update sun position based on time of day
    const hourFactor = this.timeOfDayFactor * 24
    const hour = Math.floor(hourFactor) % 24

    // Animate sun position across sky
    const sunTheta = (hour / 24) * Math.PI * 2
    const sunPhi = Math.PI / 2 - 0.5  // ~45° elevation

    this.sun.position.set(
      500 * Math.cos(sunTheta) * Math.cos(sunPhi),
      500 * Math.sin(sunPhi),
      500 * Math.sin(sunTheta) * Math.cos(sunPhi)
    )
  }

  update(dt, timeOfDayFactor) {
    // Update time of day
    this.timeOfDayFactor = timeOfDayFactor

    // Update sun position
    this._createSky()

    // Quality already applied via apply(); we can optionally adjust here
  }

  setQuality(presetKey) {
    // Apply quality preset
    const q = PRESETS[presetKey || 'high']
    this.propDensity = q ? q.propDensity : 1.0

    // Update instance counts
    if (this.trees) {
      this.trees.count = Math.floor(this.maxTrees * q.propDensity)
    }
    if (this.buildings) {
      // Buildings already created; adjust visibility or detail level if needed
    }
    if (this.rocks) {
      this.rocks.count = Math.floor(this.maxRocks * q.propDensity)
    }

    // Update sun/sky based on new quality
    this._createSky()

    return q.desc
  }
}