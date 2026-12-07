import * as THREE from 'three'
import type { BuildingKind, WorldLocation } from '../locations'
import { createAccentMaterial, palette, type SharedMaterials } from './materials'

/** Eased 0..1 values the engine drives every frame. */
export type BuildingState = { hover: number; open: number; time: number }

export type BuildingHandle = {
  id: string
  group: THREE.Group
  /** Invisible box used for picking (cheaper and steadier than raycasting every mesh). */
  hit: THREE.Mesh
  /** World-space point labels anchor to. */
  anchor: THREE.Vector3
  /** World-space point the camera looks at when focusing this building. */
  focus: THREE.Vector3
  height: number
  update: (state: BuildingState) => void
  dispose: () => void
}

export type Kit = {
  group: THREE.Group
  m: SharedMaterials
  accent: THREE.MeshStandardMaterial
  geometries: THREE.BufferGeometry[]
}

export const box = (kit: Kit, w: number, h: number, d: number, mat: THREE.Material, x = 0, y = 0, z = 0, parent: THREE.Object3D = kit.group) => {
  const geometry = new THREE.BoxGeometry(w, h, d)
  kit.geometries.push(geometry)
  const mesh = new THREE.Mesh(geometry, mat)
  mesh.position.set(x, y + h / 2, z)
  mesh.castShadow = true
  mesh.receiveShadow = true
  parent.add(mesh)
  return mesh
}

export const cylinder = (kit: Kit, rTop: number, rBottom: number, h: number, mat: THREE.Material, x = 0, y = 0, z = 0, segments = 32, parent: THREE.Object3D = kit.group) => {
  const geometry = new THREE.CylinderGeometry(rTop, rBottom, h, segments)
  kit.geometries.push(geometry)
  const mesh = new THREE.Mesh(geometry, mat)
  mesh.position.set(x, y + h / 2, z)
  mesh.castShadow = true
  mesh.receiveShadow = true
  parent.add(mesh)
  return mesh
}

/** Thin emissive window strips on all four faces of a block, as one instanced mesh. */
export const windowStrips = (kit: Kit, w: number, d: number, y0: number, h: number, perFace: number, parent: THREE.Object3D = kit.group, vertical = true) => {
  const geometry = vertical ? new THREE.BoxGeometry(0.18, h * 0.82, 0.06) : new THREE.BoxGeometry(w * 0.86, 0.18, 0.06)
  kit.geometries.push(geometry)
  const count = vertical ? perFace * 4 : perFace * 2
  const strips = new THREE.InstancedMesh(geometry, kit.accent, count)
  const matrix = new THREE.Matrix4()
  const quat = new THREE.Quaternion()
  const scale = new THREE.Vector3(1, 1, 1)
  let index = 0
  if (vertical) {
    for (let face = 0; face < 4; face += 1) {
      const angle = (face * Math.PI) / 2
      quat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), angle)
      const span = face % 2 === 0 ? w : d
      const offset = face % 2 === 0 ? d / 2 : w / 2
      for (let i = 0; i < perFace; i += 1) {
        const along = -span / 2 + (span * (i + 1)) / (perFace + 1)
        const local = new THREE.Vector3(along, y0 + h / 2, offset + 0.04).applyQuaternion(quat)
        matrix.compose(local, quat, scale)
        strips.setMatrixAt(index, matrix)
        index += 1
      }
    }
  } else {
    for (let side = 0; side < 2; side += 1) {
      quat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), side * Math.PI)
      for (let i = 0; i < perFace; i += 1) {
        const y = y0 + (h * (i + 0.5)) / perFace
        const local = new THREE.Vector3(0, y, d / 2 + 0.04).applyQuaternion(quat)
        matrix.compose(local, quat, scale)
        strips.setMatrixAt(index, matrix)
        index += 1
      }
    }
  }
  strips.instanceMatrix.needsUpdate = true
  parent.add(strips)
  return strips
}

export const interiorLight = (kit: Kit, y: number, distance = 14) => {
  const light = new THREE.PointLight(palette.teal, 0, distance, 1.6)
  light.position.set(0, y, 0)
  kit.group.add(light)
  return light
}

export type Built = {
  height: number
  roof: THREE.Object3D
  roofLift: number
  light: THREE.PointLight
  animate?: (state: BuildingState) => void
  /** Where the floating label sits, if not just above the building. */
  labelHeight?: number
  /** Extra resources (materials, geometries) owned by this building. */
  disposables?: { dispose: () => void }[]
}

function buildHq(kit: Kit): Built {
  const { m } = kit
  box(kit, 11, 1, 11, m.graphite)
  const tiers: [number, number, number][] = [
    [6.4, 7, 1],
    [5.2, 6, 8],
    [4, 5, 14],
  ]
  tiers.forEach(([size, h, y]) => {
    box(kit, size, h, size, m.glass, 0, y, 0)
    windowStrips(kit, size, size, y, h, 3)
    box(kit, size + 0.3, 0.16, size + 0.3, m.gold, 0, y + h, 0)
  })
  const roof = new THREE.Group()
  roof.position.y = 19
  const ringGeometry = new THREE.TorusGeometry(2.3, 0.14, 12, 64)
  kit.geometries.push(ringGeometry)
  const ring = new THREE.Mesh(ringGeometry, m.gold)
  ring.rotation.x = Math.PI / 2
  ring.position.y = 0.4
  roof.add(ring)
  cylinder(kit, 0.05, 0.35, 4.5, m.gold, 0, 0, 0, 12, roof)
  kit.group.add(roof)
  return { height: 23.5, roof, roofLift: 4, light: interiorLight(kit, 9, 18) }
}

function buildHospital(kit: Kit): Built {
  const { m, accent } = kit
  box(kit, 13, 0.6, 8.5, m.graphite)
  box(kit, 12, 4, 7, m.concrete, 0, 0.6, 0)
  windowStrips(kit, 12, 7, 0.6, 4, 2, kit.group, false)
  box(kit, 5, 9, 6, m.concrete, -3.4, 0.6, -0.2)
  windowStrips(kit, 5, 6, 4.6, 5, 2)
  // Medical cross on the tower face
  box(kit, 1.8, 0.55, 0.2, accent, -3.4, 7.4, 2.85)
  box(kit, 0.55, 1.8, 0.2, accent, -3.4, 6.8, 2.85)
  // Entrance canopy
  box(kit, 4, 0.2, 2, m.gold, 2.5, 3, 4.2)
  const roof = new THREE.Group()
  roof.position.set(-3.4, 9.6, -0.2)
  cylinder(kit, 2.2, 2.2, 0.2, m.graphite, 0, 0, 0, 40, roof)
  const padGeometry = new THREE.TorusGeometry(1.6, 0.08, 8, 48)
  kit.geometries.push(padGeometry)
  const pad = new THREE.Mesh(padGeometry, m.gold)
  pad.rotation.x = Math.PI / 2
  pad.position.y = 0.25
  roof.add(pad)
  kit.group.add(roof)
  return { height: 10.5, roof, roofLift: 3, light: interiorLight(kit, 4) }
}

function buildCampus(kit: Kit): Built {
  const { m } = kit
  box(kit, 13, 0.5, 11, m.graphite)
  box(kit, 4.5, 6, 9, m.glass, -3.8, 0.5, 0)
  windowStrips(kit, 4.5, 9, 0.5, 6, 3)
  box(kit, 4.5, 4, 9, m.glass, 3.8, 0.5, 0)
  windowStrips(kit, 4.5, 9, 0.5, 4, 3)
  box(kit, 3.2, 0.9, 2.2, m.gold, 0, 3.2, -1.5)
  ;[2.6, 4.6].forEach((y) => box(kit, 4.7, 0.12, 9.2, m.gold, -3.8, y, 0))
  // Courtyard lawn
  box(kit, 2.8, 0.06, 7, m.lawn, 0, 0.5, 0)
  const roof = new THREE.Group()
  roof.position.set(-3.8, 6.5, 0)
  box(kit, 4.8, 0.3, 9.3, m.graphite, 0, 0, 0, roof)
  box(kit, 3.6, 0.1, 7.6, kit.accent, 0, 0.3, 0, roof)
  kit.group.add(roof)
  return { height: 7.5, roof, roofLift: 3, light: interiorLight(kit, 3) }
}

function buildArcade(kit: Kit): Built {
  const { m, accent } = kit
  box(kit, 16, 0.4, 7, m.graphite)
  const columnGeometry = new THREE.CylinderGeometry(0.16, 0.16, 3.6, 10)
  kit.geometries.push(columnGeometry)
  const columns = new THREE.InstancedMesh(columnGeometry, m.gold, 18)
  const matrix = new THREE.Matrix4()
  for (let i = 0; i < 9; i += 1) {
    const x = -7 + i * 1.75
    matrix.makeTranslation(x, 2.2, 3)
    columns.setMatrixAt(i, matrix)
    matrix.makeTranslation(x, 2.2, -3)
    columns.setMatrixAt(i + 9, matrix)
  }
  columns.castShadow = true
  kit.group.add(columns)
  // Eight product kiosks
  const kioskGeometry = new THREE.BoxGeometry(1.2, 1.5, 1.2)
  kit.geometries.push(kioskGeometry)
  const kiosks = new THREE.InstancedMesh(kioskGeometry, m.charcoal, 8)
  const lidGeometry = new THREE.BoxGeometry(1.25, 0.14, 1.25)
  kit.geometries.push(lidGeometry)
  const lids = new THREE.InstancedMesh(lidGeometry, accent, 8)
  for (let i = 0; i < 8; i += 1) {
    const x = -6.1 + (i % 4) * 4.05
    const z = i < 4 ? -1.1 : 1.1
    matrix.makeTranslation(x, 1.15, z)
    kiosks.setMatrixAt(i, matrix)
    matrix.makeTranslation(x, 1.97, z)
    lids.setMatrixAt(i, matrix)
  }
  kiosks.castShadow = true
  kit.group.add(kiosks, lids)
  const roof = new THREE.Group()
  roof.position.y = 4
  box(kit, 17, 0.35, 7.8, m.graphite, 0, 0, 0, roof)
  box(kit, 17.4, 0.12, 8.2, m.gold, 0, -0.12, 0, roof)
  kit.group.add(roof)
  return { height: 4.6, roof, roofLift: 3.2, light: interiorLight(kit, 2.6, 16) }
}

function buildLabs(kit: Kit): Built {
  const { m, accent } = kit
  cylinder(kit, 5.4, 5.8, 0.5, m.graphite, 0, 0, 0, 48)
  cylinder(kit, 4.6, 4.6, 3, m.charcoal, 0, 0.5, 0, 48)
  cylinder(kit, 4.7, 4.7, 0.14, m.gold, 0, 3.5, 0, 48)
  // Glowing core, revealed when the dome lifts
  const coreGeometry = new THREE.IcosahedronGeometry(1.3, 1)
  kit.geometries.push(coreGeometry)
  const core = new THREE.Mesh(coreGeometry, accent)
  core.position.y = 5
  kit.group.add(core)
  const roof = new THREE.Group()
  roof.position.y = 3.6
  const domeGeometry = new THREE.SphereGeometry(4.4, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2)
  kit.geometries.push(domeGeometry)
  const dome = new THREE.Mesh(domeGeometry, m.glass)
  dome.castShadow = true
  roof.add(dome)
  const ribs = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(4.45, 1)), new THREE.LineBasicMaterial({ color: palette.teal, transparent: true, opacity: 0.35 }))
  kit.geometries.push(ribs.geometry)


  roof.add(ribs)
  kit.group.add(roof)
  // Satellite dishes
  ;[-1, 1].forEach((side) => {
    cylinder(kit, 0.1, 0.1, 2.2, m.graphite, side * 5.2, 0.5, 2.6, 8)
    const dishGeometry = new THREE.SphereGeometry(0.8, 16, 8, 0, Math.PI * 2, 0, Math.PI / 3)
    kit.geometries.push(dishGeometry)
    const dish = new THREE.Mesh(dishGeometry, m.gold)
    dish.position.set(side * 5.2, 2.9, 2.6)
    dish.rotation.x = -0.9
    kit.group.add(dish)
  })
  const animate = ({ time, open }: BuildingState) => {
    core.rotation.y = time * 0.6
    core.rotation.x = time * 0.3
    core.scale.setScalar(0.85 + open * 0.35)
    ribs.rotation.y = -time * 0.05
  }
  return { height: 8.2, roof, roofLift: 4.5, light: interiorLight(kit, 4.5), animate }
}

function buildGallery(kit: Kit): Built {
  const { m, accent } = kit
  box(kit, 12, 0.4, 8, m.graphite)
  box(kit, 10, 3.2, 4.4, m.charcoal, 0, 0.4, -1.4)
  box(kit, 9.6, 2.4, 0.1, m.glass, 0, 0.8, 0.85)
  // Three monoliths, one per live product
  for (let i = 0; i < 3; i += 1) {
    const x = -3.6 + i * 3.6
    box(kit, 2.3, 4.8, 0.36, m.gold, x, 0.4, 2.8)
    box(kit, 1.9, 4.2, 0.1, accent, x, 0.7, 3.02)
  }
  const roof = new THREE.Group()
  roof.position.set(0, 3.6, -1.4)
  const canopy = box(kit, 12.5, 0.25, 6, m.graphite, 0, 0, 0, roof)
  canopy.rotation.x = -0.08
  box(kit, 12.8, 0.1, 6.3, m.gold, 0, -0.1, 0, roof)
  kit.group.add(roof)
  return { height: 5.6, roof, roofLift: 3, light: interiorLight(kit, 2.4) }
}

function buildComms(kit: Kit): Built {
  const { m } = kit
  cylinder(kit, 4.8, 5.2, 0.5, m.graphite, 0, 0, 0, 48)
  cylinder(kit, 3.8, 3.8, 4, m.glass, 0, 0.5, 0, 48)
  windowStrips(kit, 5.2, 5.2, 0.5, 4, 4)
  cylinder(kit, 3.9, 3.9, 0.16, m.gold, 0, 2.6, 0, 48)
  const roof = new THREE.Group()
  roof.position.y = 4.5
  cylinder(kit, 4.2, 4.2, 0.3, m.graphite, 0, 0, 0, 48, roof)
  cylinder(kit, 0.12, 0.22, 11, m.graphite, 0, 0.3, 0, 10, roof)
  const tipGeometry = new THREE.SphereGeometry(0.32, 16, 12)
  kit.geometries.push(tipGeometry)
  const tip = new THREE.Mesh(tipGeometry, m.lampGlow)
  tip.position.y = 11.5
  roof.add(tip)
  kit.group.add(roof)
  // Signal rings pulse up the mast
  const ringGeometry = new THREE.TorusGeometry(1, 0.04, 6, 48)
  kit.geometries.push(ringGeometry)
  const ringMaterial = new THREE.MeshBasicMaterial({ color: palette.teal, transparent: true, opacity: 0.6, depthWrite: false })
  const rings = [0, 1, 2].map((i) => {
    const ring = new THREE.Mesh(ringGeometry, ringMaterial.clone())
    ring.rotation.x = Math.PI / 2
    ring.userData.offset = i / 3
    roof.add(ring)
    return ring
  })
  const animate = ({ time, hover }: BuildingState) => {
    rings.forEach((ring) => {
      const t = (time * (0.35 + hover * 0.4) + (ring.userData.offset as number)) % 1
      ring.position.y = 2 + t * 9
      ring.scale.setScalar(0.6 + t * 2.4)
      ;(ring.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.7
    })
  }
  return { height: 16.5, roof, roofLift: 2.5, light: interiorLight(kit, 2.5), animate }
}

/** Auto: a glass showroom under a cantilevered roof, with a car turning on a turntable out front. */
function buildShowroom(kit: Kit): Built {
  const { m, accent } = kit
  box(kit, 12, 0.4, 10, m.graphite)
  box(kit, 9.5, 3.6, 5.5, m.glass, 0, 0.4, -1.6)
  windowStrips(kit, 9.5, 5.5, 0.4, 3.6, 4)
  // Pylon with the brand light
  box(kit, 0.6, 7, 0.6, m.graphite, 5.2, 0.4, -3.8)
  box(kit, 0.2, 5.6, 0.62, accent, 5.2, 1.4, -3.8)
  // Turntable and car
  cylinder(kit, 2.6, 2.6, 0.12, m.gold, 0, 0.4, 2.8, 48)
  const car = new THREE.Group()
  car.position.set(0, 0.52, 2.8)
  box(kit, 3, 0.55, 1.35, m.gold, 0, 0.25, 0, car)
  box(kit, 1.6, 0.5, 1.15, m.glass, -0.2, 0.8, 0, car)
  const wheelGeometry = new THREE.CylinderGeometry(0.32, 0.32, 0.22, 16)
  kit.geometries.push(wheelGeometry)
  ;[
    [-1, 0.68],
    [1, 0.68],
    [-1, -0.68],
    [1, -0.68],
  ].forEach(([x, z]) => {
    const wheel = new THREE.Mesh(wheelGeometry, m.charcoal)
    wheel.rotation.x = Math.PI / 2
    wheel.position.set(x, 0.3, z)
    car.add(wheel)
  })
  kit.group.add(car)
  const roof = new THREE.Group()
  roof.position.set(0, 4, -0.8)
  box(kit, 12.4, 0.35, 8, m.graphite, 0, 0, 0, roof)
  box(kit, 12.6, 0.12, 8.2, m.gold, 0, -0.12, 0, roof)
  kit.group.add(roof)
  const animate = ({ time, hover }: BuildingState) => {
    car.rotation.y = time * (0.35 + hover * 0.6)
  }
  return { height: 7.4, roof, roofLift: 3, light: interiorLight(kit, 2.4), animate }
}

/** Pharmacy store: a clean pharmacy block with a glowing cross that turns on the roof and a capsule sculpture. */
function buildPharmacy(kit: Kit): Built {
  const { m, accent } = kit
  box(kit, 10, 0.4, 9, m.graphite)
  box(kit, 8, 4.6, 6, m.concrete, 0, 0.4, -0.8)
  box(kit, 7.2, 2.6, 0.1, m.glass, 0, 0.7, 2.25)
  windowStrips(kit, 8, 6, 3.3, 1.5, 1, kit.group, false)
  box(kit, 7.6, 0.18, 1.6, m.gold, 0, 3.4, 2.9)
  // Capsule sculpture
  const capsuleGeometry = new THREE.CapsuleGeometry(0.45, 1.4, 6, 16)
  kit.geometries.push(capsuleGeometry)
  const capsule = new THREE.Mesh(capsuleGeometry, m.gold)
  capsule.position.set(-3.6, 1.6, 3.4)
  capsule.rotation.z = 0.9
  capsule.castShadow = true
  kit.group.add(capsule)
  const roof = new THREE.Group()
  roof.position.set(0, 5, -0.8)
  box(kit, 8.4, 0.3, 6.4, m.graphite, 0, 0, 0, roof)
  const cross = new THREE.Group()
  cross.position.y = 2.2
  box(kit, 2.6, 0.8, 0.5, accent, 0, -0.4, 0, cross)
  box(kit, 0.8, 2.6, 0.5, accent, 0, -1.3, 0, cross)
  cylinder(kit, 0.08, 0.08, 1.2, m.graphite, 0, -2.2, 0, 8, cross)
  roof.add(cross)
  kit.group.add(roof)
  const animate = ({ time, hover }: BuildingState) => {
    cross.rotation.y = time * (0.5 + hover * 0.8)
    capsule.position.y = 1.6 + Math.sin(time * 1.2) * 0.15
  }
  return { height: 9.2, roof, roofLift: 2.6, light: interiorLight(kit, 2.6), animate }
}

/** Inventory: a distribution facility with a sawtooth roof, loading docks, and stacked crates. */
function buildWarehouse(kit: Kit): Built {
  const { m, accent } = kit
  box(kit, 14, 0.4, 11, m.graphite)
  box(kit, 11, 4, 7, m.charcoal, -0.6, 0.4, -1.2)
  // Loading docks
  for (let i = 0; i < 3; i += 1) {
    box(kit, 1.8, 2.2, 0.1, accent, -4 + i * 3, 0.4, 2.35)
    box(kit, 2.2, 0.15, 1.2, m.gold, -4 + i * 3, 2.7, 2.9)
  }
  // Stacked crates
  const crateGeometry = new THREE.BoxGeometry(1, 1, 1)
  kit.geometries.push(crateGeometry)
  const crates = new THREE.InstancedMesh(crateGeometry, m.concrete, 9)
  const lids = new THREE.InstancedMesh(new THREE.BoxGeometry(1.02, 0.1, 1.02), accent, 9)
  kit.geometries.push(lids.geometry)
  const matrix = new THREE.Matrix4()
  const stack: [number, number, number][] = [
    [5.4, 0, 1.6],
    [5.4, 0, 0.5],
    [5.4, 0, -0.6],
    [6.5, 0, 1.6],
    [6.5, 0, 0.5],
    [5.4, 1, 1.05],
    [5.4, 1, -0.05],
    [6.5, 1, 1.05],
    [5.4, 2, 0.5],
  ]
  stack.forEach(([x, layer, z], index) => {
    matrix.makeTranslation(x, 0.9 + layer, z)
    crates.setMatrixAt(index, matrix)
    matrix.makeTranslation(x, 1.42 + layer, z)
    lids.setMatrixAt(index, matrix)
  })
  crates.castShadow = true
  kit.group.add(crates, lids)
  // Sawtooth roof
  const roof = new THREE.Group()
  roof.position.set(-0.6, 4.4, -1.2)
  for (let i = 0; i < 4; i += 1) {
    const x = -4.1 + i * 2.75
    const slope = box(kit, 2.9, 0.18, 7, m.graphite, x, 0.6, 0, roof)
    slope.rotation.z = 0.42
    box(kit, 0.12, 1.2, 7, accent, x + 1.3, 0, 0, roof)
  }
  kit.group.add(roof)
  return { height: 6.4, roof, roofLift: 2.8, light: interiorLight(kit, 2.6, 16) }
}

const builders: Record<Exclude<BuildingKind, 'construction'>, (kit: Kit) => Built> = {
  showroom: buildShowroom,
  pharmacy: buildPharmacy,
  warehouse: buildWarehouse,
  hq: buildHq,
  hospital: buildHospital,
  campus: buildCampus,
  arcade: buildArcade,
  labs: buildLabs,
  gallery: buildGallery,
  comms: buildComms,
}

export function createBuilding(location: WorldLocation, m: SharedMaterials): BuildingHandle {
  if (location.kind === 'construction') throw new Error('Construction sites are built by engine/construction.ts')
  return assembleBuilding(location, m, builders[location.kind])
}

/** Wraps a builder's output with placement, picking, hover, and the open animation. */
export function assembleBuilding(location: WorldLocation, m: SharedMaterials, build: (kit: Kit) => Built): BuildingHandle {
  const group = new THREE.Group()
  const accent = createAccentMaterial()
  const kit: Kit = { group, m, accent, geometries: [] }
  const built = build(kit)

  const [x, z] = location.position
  group.position.set(x, 0, z)
  group.rotation.y = THREE.MathUtils.degToRad(location.rotation)

  const hitGeometry = new THREE.CylinderGeometry(location.radius, location.radius, built.height, 12)
  kit.geometries.push(hitGeometry)
  const hit = new THREE.Mesh(hitGeometry, m.hit)
  hit.position.set(x, built.height / 2, z)
  hit.userData.locationId = location.id

  const roofBase = built.roof.position.y
  const baseAccent = accent.emissiveIntensity

  const update = (state: BuildingState) => {
    const { hover, open } = state
    group.position.y = hover * 0.35
    accent.emissiveIntensity = baseAccent + hover * 1.1 + open * 1.4
    built.roof.position.y = roofBase + open * built.roofLift
    built.roof.rotation.y = open * 0.25
    built.light.intensity = open * 60 + hover * 6
    built.animate?.(state)
  }

  return {
    id: location.id,
    group,
    hit,
    anchor: new THREE.Vector3(x, built.labelHeight ?? built.height + 2.2, z),
    focus: new THREE.Vector3(x, Math.min(built.height * 0.45, 6), z),
    height: built.height,
    update,
    dispose: () => {
      kit.geometries.forEach((geometry) => geometry.dispose())
      built.disposables?.forEach((item) => item.dispose())
      accent.dispose()
      group.traverse((object) => {
        const material = (object as THREE.Mesh).material as THREE.Material | undefined
        if (material && material !== accent && !Object.values(m).includes(material as never)) material.dispose()
      })
    },
  }
}
