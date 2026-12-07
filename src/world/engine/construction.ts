/**
 * Construction sites, loaded only when at least one site is enabled. Everything repeated
 * (columns, scaffold poles, barriers, cones, workers) is instanced, and the per-frame work is a
 * handful of matrix updates.
 */
import * as THREE from 'three'
import { getConstructionSite, type ConstructionModel } from '../construction'
import type { WorldLocation } from '../locations'
import { assembleBuilding, box, cylinder, interiorLight, windowStrips, type BuildingHandle, type BuildingState, type Built, type Kit } from './buildings'
import { palette, type SharedMaterials } from './materials'

type Dimensions = { w: number; d: number; levels: number; floor: number; finished: number }

/** Proportions per model: footprint, total planned levels, and how many are already closed in. */
const models: Record<ConstructionModel, Dimensions> = {
  campus: { w: 7, d: 5, levels: 3, floor: 2.6, finished: 1 },
  tower: { w: 4.6, d: 4.6, levels: 5, floor: 2.4, finished: 2 },
  depot: { w: 8, d: 5.4, levels: 2, floor: 2.8, finished: 1 },
  lab: { w: 5.6, d: 5.6, levels: 3, floor: 2.6, finished: 1 },
}

const tmpMatrix = new THREE.Matrix4()
const tmpQuat = new THREE.Quaternion()
const tmpPos = new THREE.Vector3()
const tmpScale = new THREE.Vector3(1, 1, 1)
const up = new THREE.Vector3(0, 1, 0)

function instanced(kit: Kit, geometry: THREE.BufferGeometry, material: THREE.Material, transforms: [number, number, number, number?][], shadow = true) {
  kit.geometries.push(geometry)
  const mesh = new THREE.InstancedMesh(geometry, material, transforms.length)
  transforms.forEach(([x, y, z, rotY = 0], index) => {
    tmpQuat.setFromAxisAngle(up, rotY)
    tmpMatrix.compose(tmpPos.set(x, y, z), tmpQuat, tmpScale.set(1, 1, 1))
    mesh.setMatrixAt(index, tmpMatrix)
  })
  mesh.castShadow = shadow
  mesh.receiveShadow = true
  kit.group.add(mesh)
  return mesh
}

type WorkerPlan =
  | { kind: 'walk'; from: [number, number, number]; to: [number, number, number]; speed: number; phase: number; carry?: boolean }
  | { kind: 'work'; at: [number, number, number]; facing: number; phase: number; motion: 'hammer' | 'lift' | 'look' }

function buildSite(kit: Kit, model: ConstructionModel): Built {
  const { m } = kit
  const dims = models[model]
  const { w, d, levels, floor, finished } = dims
  const disposables: { dispose: () => void }[] = []
  const own = <T extends { dispose: () => void }>(item: T) => {
    disposables.push(item)
    return item
  }

  const dirt = own(new THREE.MeshStandardMaterial({ color: '#24211d', roughness: 1, metalness: 0 }))
  const steel = own(new THREE.MeshStandardMaterial({ color: '#8b8f96', roughness: 0.5, metalness: 0.7 }))
  const vest = own(new THREE.MeshStandardMaterial({ color: palette.tealDeep, emissive: palette.teal, emissiveIntensity: 0.35, roughness: 0.6 }))
  const workwear = own(new THREE.MeshStandardMaterial({ color: '#2a2d33', roughness: 0.9 }))
  const skin = own(new THREE.MeshStandardMaterial({ color: '#8a705c', roughness: 0.8 }))
  const lamp = own(new THREE.MeshBasicMaterial({ color: palette.gold }))
  const beacon = own(new THREE.MeshBasicMaterial({ color: palette.gold, transparent: true }))

  const plotW = w + 4
  const plotD = d + 4

  // Ground and perimeter
  box(kit, plotW, 0.1, plotD, dirt, 0, 0, 0).castShadow = false
  const barriers: [number, number, number, number?][] = []
  const posts: [number, number, number, number?][] = []
  for (let x = -plotW / 2 + 0.9; x < plotW / 2 - 0.5; x += 1.8) {
    barriers.push([x, 0.45, -plotD / 2])
    if (Math.abs(x) > 1.4) barriers.push([x, 0.45, plotD / 2]) // gap for the entrance
  }
  for (let z = -plotD / 2 + 0.9; z < plotD / 2 - 0.5; z += 1.8) {
    barriers.push([-plotW / 2, 0.45, z, Math.PI / 2])
    barriers.push([plotW / 2, 0.45, z, Math.PI / 2])
  }
  barriers.forEach(([x, , z, r]) => posts.push([x + (r ? 0 : 0.85), 0.4, z + (r ? 0.85 : 0)]))
  instanced(kit, new THREE.BoxGeometry(1.6, 0.5, 0.06), m.gold, barriers)
  instanced(kit, new THREE.BoxGeometry(0.1, 0.8, 0.1), m.charcoal, posts, false)

  // Hazard sign beside the entrance
  box(kit, 1.5, 0.75, 0.06, m.charcoal, 2.4, 0.5, plotD / 2 + 0.05)
  box(kit, 1.3, 0.12, 0.07, m.gold, 2.4, 0.95, plotD / 2 + 0.06)
  box(kit, 1.3, 0.12, 0.07, m.gold, 2.4, 0.65, plotD / 2 + 0.06)

  // Safety cones at the entrance
  instanced(
    kit,
    new THREE.ConeGeometry(0.16, 0.5, 10),
    m.gold,
    [
      [-1.1, 0.35, plotD / 2 + 0.6],
      [1.1, 0.35, plotD / 2 + 0.6],
      [-0.4, 0.35, plotD / 2 + 1.1],
      [0.5, 0.35, plotD / 2 + 1.2],
    ],
    false,
  )

  // Finished lower levels: closed in, with a few lit windows
  const base = 0.1
  for (let level = 0; level < finished; level += 1) {
    const y = base + level * floor
    box(kit, w, floor - 0.18, d, m.concrete, 0, y, 0)
    windowStrips(kit, w, d, y + 0.3, floor - 0.8, 3)
    box(kit, w + 0.2, 0.18, d + 0.2, m.graphite, 0, y + floor - 0.18, 0)
  }

  // Unfinished upper levels: bare columns and partial slabs. The top level is the "roof" that lifts.
  const columns: [number, number, number, number?][] = []
  const cols = Math.max(3, Math.round(w / 2.2) + 1)
  const rows = Math.max(3, Math.round(d / 2.2) + 1)
  const roof = new THREE.Group()
  for (let level = finished; level < levels; level += 1) {
    const y = base + level * floor
    const top = level === levels - 1
    for (let i = 0; i < cols; i += 1) {
      for (let j = 0; j < rows; j += 1) {
        // The highest level is only partly framed, on one side.
        if (top && i > cols / 2) continue
        columns.push([-w / 2 + (w * i) / (cols - 1), y + floor / 2, -d / 2 + (d * j) / (rows - 1)])
      }
    }
    const slabWidth = top ? w * 0.55 : w
    const slab = box(kit, slabWidth, 0.18, d, m.concrete, -(w - slabWidth) / 2, y + floor - 0.18, 0, top ? roof : kit.group)
    slab.castShadow = true
  }
  instanced(kit, new THREE.BoxGeometry(0.2, floor, 0.2), m.concrete, columns)
  kit.group.add(roof)

  // Scaffolding on the front and one side
  // Scaffolding wraps only the finished floors and the one being built above them.
  const scaffoldHeight = base + (finished + 1) * floor + 0.6
  const poles: [number, number, number, number?][] = []
  const ledgers: [number, number, number, number?][] = []
  for (let x = -w / 2; x <= w / 2 + 0.01; x += w / Math.max(2, Math.round(w / 2.4))) {
    poles.push([x, scaffoldHeight / 2, d / 2 + 0.35], [x, scaffoldHeight / 2, d / 2 + 0.95])
  }
  for (let z = -d / 2; z <= d / 2 + 0.01; z += d / Math.max(2, Math.round(d / 2.4))) {
    poles.push([w / 2 + 0.35, scaffoldHeight / 2, z], [w / 2 + 0.95, scaffoldHeight / 2, z])
  }
  for (let y = 1.2; y < scaffoldHeight; y += 1.3) {
    ledgers.push([0, y, d / 2 + 0.65], [w / 2 + 0.65, y, 0, Math.PI / 2])
  }
  instanced(kit, new THREE.BoxGeometry(0.06, scaffoldHeight, 0.06), steel, poles, false)
  instanced(kit, new THREE.BoxGeometry(w + 0.4, 0.06, 0.62), m.graphite, ledgers.filter((_, i) => i % 2 === 0), false)
  instanced(kit, new THREE.BoxGeometry(d + 0.4, 0.06, 0.62), m.graphite, ledgers.filter((_, i) => i % 2 === 1), false)

  // Materials: stacked beams and block pallets
  instanced(
    kit,
    new THREE.BoxGeometry(2.4, 0.14, 0.18),
    m.charcoal,
    [
      [-w / 2 - 0.9, 0.2, d / 2 + 1.1, 0.1],
      [-w / 2 - 0.9, 0.2, d / 2 + 1.4, 0.1],
      [-w / 2 - 0.9, 0.34, d / 2 + 1.25, 0.1],
      [-w / 2 - 0.9, 0.48, d / 2 + 1.25, 0.1],
    ],
    false,
  )
  instanced(
    kit,
    new THREE.BoxGeometry(0.7, 0.45, 0.7),
    m.concrete,
    [
      [-w / 2 - 0.4, 0.33, -d / 2 - 0.9],
      [-w / 2 + 0.45, 0.33, -d / 2 - 0.9],
      [-w / 2 - 0.4, 0.78, -d / 2 - 0.9],
    ],
    false,
  )

  // Work lights on two corner posts
  ;[
    [-plotW / 2 + 0.4, plotD / 2 - 0.4],
    [plotW / 2 - 0.4, -plotD / 2 + 0.4],
  ].forEach(([x, z]) => {
    cylinder(kit, 0.06, 0.08, 3.2, m.graphite, x, 0, z, 8)
    box(kit, 0.5, 0.26, 0.2, lamp, x, 3.1, z)
  })

  // Tower crane at the back corner
  const craneX = -w / 2 - 1
  const craneZ = -d / 2 - 1.1
  const mastHeight = base + levels * floor + 6
  box(kit, 1.2, 0.5, 1.2, m.concrete, craneX, 0, craneZ)
  box(kit, 0.5, mastHeight, 0.5, m.gold, craneX, 0.5, craneZ)
  const mastEdges = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(0.52, mastHeight, 0.52, 1, Math.round(mastHeight / 1.2), 1)), own(new THREE.LineBasicMaterial({ color: '#1c1c1f' })))
  kit.geometries.push(mastEdges.geometry)
  mastEdges.position.set(craneX, 0.5 + mastHeight / 2, craneZ)
  kit.group.add(mastEdges)

  const slew = new THREE.Group()
  slew.position.set(craneX, 0.5 + mastHeight, craneZ)
  kit.group.add(slew)
  const jibLength = Math.max(w, d) + 5
  box(kit, 0.8, 0.7, 0.8, m.charcoal, 0, 0, 0, slew) // cab
  box(kit, 0.32, 0.32, jibLength, m.gold, 0, 0.7, jibLength / 2 - 0.4, slew) // jib
  box(kit, 0.32, 0.32, 3.2, m.gold, 0, 0.7, -1.9, slew) // counter-jib
  box(kit, 0.9, 0.7, 0.9, m.charcoal, 0, 0.35, -3.2, slew) // counterweight
  cylinder(kit, 0.02, 0.22, 1.6, m.gold, 0, 1, 0, 6, slew) // apex
  const beaconMesh = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), beacon)
  kit.geometries.push(beaconMesh.geometry)
  beaconMesh.position.set(0, 2.7, 0)
  slew.add(beaconMesh)

  const trolley = new THREE.Group()
  trolley.position.set(0, 0.6, jibLength * 0.6)
  slew.add(trolley)
  box(kit, 0.4, 0.15, 0.5, m.charcoal, 0, -0.1, 0, trolley)
  const cableGeometry = new THREE.BoxGeometry(0.03, 1, 0.03)
  kit.geometries.push(cableGeometry)
  const cable = new THREE.Mesh(cableGeometry, m.charcoal)
  trolley.add(cable)
  const load = new THREE.Group()
  trolley.add(load)
  box(kit, 1.2, 0.18, 0.5, m.charcoal, 0, 0, 0, load)
  box(kit, 1.2, 0.18, 0.5, m.charcoal, 0, 0.2, 0, load)

  // Workers: low-poly figures in workwear, teal vests, and gold helmets.
  const plans: WorkerPlan[] = [
    { kind: 'walk', from: [-1.6, base, d / 2 + 1.6], to: [1.8, base, d / 2 + 1.6], speed: 0.16, phase: 0 },
    { kind: 'walk', from: [-w / 2 - 0.9, base, d / 2 + 1.9], to: [w / 2 - 0.6, base, d / 2 + 1.9], speed: 0.12, phase: 0.4, carry: true },
    // Scaffold workers stand on planks (planks sit every 1.3 units from 1.2 up).
    { kind: 'work', at: [-w / 4, 2.53, d / 2 + 0.65], facing: Math.PI, phase: 0.2, motion: 'hammer' },
    { kind: 'work', at: [w / 2 + 0.65, 3.83, d / 6], facing: -Math.PI / 2, phase: 0.6, motion: 'hammer' },
    { kind: 'work', at: [-w / 2 - 0.9, base, d / 2 + 0.6], facing: 0.4, phase: 0.1, motion: 'lift' },
    { kind: 'work', at: [craneX + 1.2, base, craneZ + 0.6], facing: 2.4, phase: 0.8, motion: 'look' },
    { kind: 'walk', from: [w / 4, base + floor * finished, -d / 3], to: [w / 4, base + floor * finished, d / 3], speed: 0.1, phase: 0.7 },
  ]
  const bodyGeometry = new THREE.CapsuleGeometry(0.13, 0.42, 3, 8)
  const vestGeometry = new THREE.CylinderGeometry(0.155, 0.15, 0.26, 8)
  const headGeometry = new THREE.SphereGeometry(0.09, 10, 8)
  const helmetGeometry = new THREE.SphereGeometry(0.11, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2)
  const crateGeometry = new THREE.BoxGeometry(0.34, 0.22, 0.26)
  const bodies = instanced(kit, bodyGeometry, workwear, plans.map(() => [0, 0, 0] as [number, number, number]), false)
  const vests = instanced(kit, vestGeometry, vest, plans.map(() => [0, 0, 0] as [number, number, number]), false)
  const heads = instanced(kit, headGeometry, skin, plans.map(() => [0, 0, 0] as [number, number, number]), false)
  const helmets = instanced(kit, helmetGeometry, m.gold, plans.map(() => [0, 0, 0] as [number, number, number]), false)
  const crates = instanced(kit, crateGeometry, m.concrete, [[0, 0, 0]], false)

  const place = (mesh: THREE.InstancedMesh, index: number, x: number, y: number, z: number, yaw: number, pitch = 0) => {
    tmpQuat.setFromEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ'))
    tmpMatrix.compose(tmpPos.set(x, y, z), tmpQuat, tmpScale.set(1, 1, 1))
    mesh.setMatrixAt(index, tmpMatrix)
  }

  const poseWorkers = (time: number) => {
    plans.forEach((plan, index) => {
      let x: number
      let y: number
      let z: number
      let yaw: number
      let pitch = 0
      let bob = 0
      if (plan.kind === 'walk') {
        // Ping-pong along the route with eased turns at each end.
        const cycle = (time * plan.speed + plan.phase) % 2
        const forward = cycle < 1
        const t = forward ? cycle : 2 - cycle
        const s = t * t * (3 - 2 * t)
        x = plan.from[0] + (plan.to[0] - plan.from[0]) * s
        y = plan.from[1]
        z = plan.from[2] + (plan.to[2] - plan.from[2]) * s
        const dx = (plan.to[0] - plan.from[0]) * (forward ? 1 : -1)
        const dz = (plan.to[2] - plan.from[2]) * (forward ? 1 : -1)
        yaw = Math.atan2(dx, dz)
        bob = Math.abs(Math.sin(time * 7 + index)) * 0.04
      } else {
        ;[x, y, z] = plan.at
        yaw = plan.facing
        if (plan.motion === 'hammer') pitch = Math.max(0, Math.sin(time * 3.2 + plan.phase * 6)) * 0.35
        if (plan.motion === 'lift') bob = -Math.max(0, Math.sin(time * 1.1 + plan.phase * 6)) * 0.12
        if (plan.motion === 'look') yaw = plan.facing + Math.sin(time * 0.4 + plan.phase) * 0.5
      }
      const lift = y + bob
      place(bodies, index, x, lift + 0.34, z, yaw, pitch * 0.5)
      place(vests, index, x, lift + 0.48, z, yaw, pitch * 0.5)
      const headX = x + Math.sin(yaw) * pitch * 0.12
      const headZ = z + Math.cos(yaw) * pitch * 0.12
      place(heads, index, headX, lift + 0.78, headZ, yaw)
      place(helmets, index, headX, lift + 0.82, headZ, yaw)
      if (plan.kind === 'walk' && plan.carry) place(crates, 0, x + Math.sin(yaw) * 0.2, lift + 0.62, z + Math.cos(yaw) * 0.2, yaw)
    })
    bodies.instanceMatrix.needsUpdate = true
    vests.instanceMatrix.needsUpdate = true
    heads.instanceMatrix.needsUpdate = true
    helmets.instanceMatrix.needsUpdate = true
    crates.instanceMatrix.needsUpdate = true
  }

  const animate = ({ time, hover }: BuildingState) => {
    // Slow, realistic slewing: a gentle back-and-forth, never a full spin.
    slew.rotation.y = Math.sin(time * 0.07) * 1.1 + 0.6
    trolley.position.z = jibLength * 0.55 + Math.sin(time * 0.11) * jibLength * 0.2
    const drop = 3.2 + Math.sin(time * 0.13 + 1) * 1.6
    cable.scale.y = drop
    cable.position.y = -drop / 2 - 0.15
    load.position.y = -drop - 0.35
    beacon.opacity = 0.35 + 0.65 * Math.max(0, Math.sin(time * 2.4))
    lamp.color.setScalar(1).lerp(palette.gold, 0.6 + 0.1 * Math.sin(time * 5) + hover * 0.2)
    poseWorkers(time)
  }
  poseWorkers(0)
  animate({ time: 0, hover: 0, open: 0 })

  return {
    height: base + finished * floor + 0.6,
    roof,
    roofLift: 1.6,
    light: interiorLight(kit, floor * 0.6, 12),
    animate,
    labelHeight: base + levels * floor + 2.4,
    disposables,
  }
}

export function createConstructionSite(location: WorldLocation, m: SharedMaterials): BuildingHandle {
  const site = getConstructionSite(location.id)
  return assembleBuilding(location, m, (kit) => buildSite(kit, site?.model ?? 'campus'))
}
