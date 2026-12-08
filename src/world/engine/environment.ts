import * as THREE from 'three'
import { CITY, angleOf, cityLawns, districtGate, districts, parkSector, polar, sectorBand } from '../city'
import { cityRoads, futurePlots, roadWidth, type WorldLocation } from '../locations'
import { palette, type SharedMaterials } from './materials'

/** City radius (kept for camera fitting and shadow coverage). */
export const CITY_RADIUS = CITY.radius

export type Environment = {
  root: THREE.Group
  /** Gold ring under each building; opacity follows hover. */
  plazaRings: Map<string, THREE.MeshBasicMaterial>
  update: (time: number) => void
  dispose: () => void
}

type Options = { quality: 'high' | 'low'; reducedMotion: boolean }

/** Deterministic pseudo-random so the world looks the same on every visit. */
function seeded(seed: number) {
  let s = seed
  return () => {
    s = (s * 16807) % 2147483647
    return (s - 1) / 2147483646
  }
}

function distanceToSegment(px: number, pz: number, ax: number, az: number, bx: number, bz: number) {
  const dx = bx - ax
  const dz = bz - az
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz)))
  return Math.hypot(px - (ax + t * dx), pz - (az + t * dz))
}

const rad = (degrees: number) => (degrees * Math.PI) / 180

/** Is the angle (degrees) inside a sector, allowing sectors that start below zero? */
const inSector = (angle: number, [from, to]: [number, number]) => {
  const a = ((angle - from) % 360 + 360) % 360
  return a <= to - from
}

export function createEnvironment(locations: WorldLocation[], m: SharedMaterials, options: Options): Environment {
  const root = new THREE.Group()
  const geometries: THREE.BufferGeometry[] = []
  const materials: THREE.Material[] = []
  const track = <T extends THREE.BufferGeometry>(g: T) => {
    geometries.push(g)
    return g
  }
  const own = <T extends THREE.Material>(material: T) => {
    materials.push(material)
    return material
  }
  const random = seeded(27)
  const matrix = new THREE.Matrix4()
  const quat = new THREE.Quaternion()
  const scale = new THREE.Vector3()
  const up = new THREE.Vector3(0, 1, 0)
  const R = CITY.radius
  const landmarks: { x: number; z: number }[] = []

  /** A flat mesh on the ground. RingGeometry lies in XY; rotating it flat maps angle a to -a, so sectors are mirrored here. */
  const flat = (geometry: THREE.BufferGeometry, material: THREE.Material, y: number) => {
    const mesh = new THREE.Mesh(track(geometry), material)
    mesh.rotation.x = -Math.PI / 2
    mesh.position.y = y
    mesh.receiveShadow = true
    root.add(mesh)
    return mesh
  }
  const sector = (inner: number, outer: number, [from, to]: [number, number], material: THREE.Material, y: number) =>
    flat(new THREE.RingGeometry(inner, outer, Math.max(12, Math.round(to - from)), 1, rad(-to), rad(to - from)), material, y)

  // ---------- One landmass ----------
  const top = new THREE.Mesh(track(new THREE.CylinderGeometry(R, R - 1.5, 2.4, 128)), m.stone)
  top.position.set(0, -1.2, 0)
  top.receiveShadow = true
  root.add(top)

  const depth = R * 0.6
  const underside = new THREE.Mesh(track(new THREE.ConeGeometry(R - 1.5, depth, 64, 4)), m.rock)
  underside.rotation.x = Math.PI
  underside.position.set(0, -2.4 - depth / 2, 0)
  const positions = underside.geometry.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < positions.count; i += 1) {
    if (positions.getY(i) < depth / 2 - 0.1) {
      const jitter = 0.86 + random() * 0.28
      positions.setX(i, positions.getX(i) * jitter)
      positions.setZ(i, positions.getZ(i) * jitter)
    }
  }
  underside.geometry.computeVertexNormals()
  root.add(underside)

  const rim = new THREE.Mesh(track(new THREE.TorusGeometry(R, 0.14, 8, 220)), m.gold)
  rim.rotation.x = Math.PI / 2
  rim.position.y = 0.02
  root.add(rim)

  // ---------- District sectors, park, and the central district ----------
  const [bandIn, bandOut] = sectorBand()
  districts.forEach((district) => {
    const material = own(new THREE.MeshStandardMaterial({ color: district.tint, roughness: 0.95, metalness: 0.02 }))
    if (district.sector) sector(bandIn, bandOut, district.sector, material, 0.012)
    else flat(new THREE.CircleGeometry(CITY.ringRoad - CITY.ringWidth / 2 - 0.6, 128), material, 0.012)
  })
  sector(bandIn, bandOut, parkSector, m.lawn, 0.014)
  // Welcome plaza around Headquarters
  flat(new THREE.CircleGeometry(CITY.welcomePlaza, 96), m.path, 0.03)
  const welcomeRing = flat(new THREE.RingGeometry(CITY.welcomePlaza - 0.18, CITY.welcomePlaza, 128), m.gold, 0.04)
  welcomeRing.receiveShadow = false

  // ---------- Ring road ----------
  const ringIn = CITY.ringRoad - CITY.ringWidth / 2
  const ringOut = CITY.ringRoad + CITY.ringWidth / 2
  flat(new THREE.RingGeometry(ringIn, ringOut, 192), m.path, 0.035)
  flat(new THREE.RingGeometry(ringIn - 0.12, ringIn, 192), m.gold, 0.04)
  flat(new THREE.RingGeometry(ringOut, ringOut + 0.12, 192), m.gold, 0.04)

  // ---------- Avenues, streets, and the development lane ----------
  const roads = cityRoads()
  const lampSpots: [number, number][] = []
  const dashes: { x: number; z: number; angle: number }[] = []
  roads.forEach(({ from: [ax, az], to: [bx, bz], kind }) => {
    const length = Math.hypot(bx - ax, bz - az)
    const angle = Math.atan2(bx - ax, bz - az)
    const width = roadWidth(kind)
    const road = new THREE.Mesh(track(new THREE.BoxGeometry(width, 0.06, length)), m.path)
    road.position.set((ax + bx) / 2, 0.045, (az + bz) / 2)
    road.rotation.y = angle
    road.receiveShadow = true
    root.add(road)
    const nx = (bz - az) / length
    const nz = -(bx - ax) / length
    const spacing = kind === 'avenue' ? 6 : 5
    for (let d = 8; d < length - 6; d += spacing) {
      const t = d / length
      const sides = kind === 'avenue' ? [1, -1] : [Math.round(d / spacing) % 2 === 0 ? 1 : -1]
      sides.forEach((side) => lampSpots.push([ax + (bx - ax) * t + nx * (width / 2 + 0.7) * side, az + (bz - az) * t + nz * (width / 2 + 0.7) * side]))
    }
    if (kind === 'avenue') {
      for (let d = CITY.welcomePlaza + 1; d < length - 4; d += 2.4) {
        const t = d / length
        dashes.push({ x: ax + (bx - ax) * t, z: az + (bz - az) * t, angle })
      }
    }
  })
  // Ring road centre line and lamps on both curbs
  const ringSteps = Math.round((Math.PI * 2 * CITY.ringRoad) / 2.4)
  for (let i = 0; i < ringSteps; i += 1) {
    const a = (i / ringSteps) * 360
    const [x, z] = polar(CITY.ringRoad, a)
    dashes.push({ x, z, angle: -rad(a) })
  }
  for (let a = 4; a < 360; a += 9) {
    const nearAvenue = districts.some((district) => district.sector && Math.abs(((a - angleOf(district.hub) + 540) % 360) - 180) < 4)
    if (!nearAvenue) lampSpots.push(polar(ringOut + 0.7, a), polar(ringIn - 0.7, a + 4.5))
  }
  const dashMesh = new THREE.InstancedMesh(track(new THREE.BoxGeometry(0.12, 0.02, 1.1)), m.lampGlow, dashes.length)
  dashes.forEach(({ x, z, angle }, i) => {
    quat.setFromAxisAngle(up, angle)
    matrix.compose(new THREE.Vector3(x, 0.08, z), quat, scale.set(1, 1, 1))
    dashMesh.setMatrixAt(i, matrix)
  })
  root.add(dashMesh)

  // ---------- District gates and squares ----------
  const gateParts: THREE.Matrix4[] = []
  const lintels: THREE.Matrix4[] = []
  districts.forEach((district) => {
    if (!district.sector) return
    const { position: [gx, gz], angle } = districtGate(district)
    // The gate spans the avenue, so its crossbar is perpendicular to it.
    const across = new THREE.Vector2(-Math.sin(rad(angle)), Math.cos(rad(angle)))
    const span = CITY.avenueWidth / 2 + 0.9
    const yaw = Math.atan2(Math.cos(rad(angle)), Math.sin(rad(angle)))
    quat.setFromAxisAngle(up, yaw)
    ;[-1, 1].forEach((side) => {
      gateParts.push(new THREE.Matrix4().compose(new THREE.Vector3(gx + across.x * span * side, 2, gz + across.y * span * side), quat, new THREE.Vector3(1, 1, 1)))
    })
    lintels.push(new THREE.Matrix4().compose(new THREE.Vector3(gx, 4.1, gz), quat, new THREE.Vector3(1, 1, 1)))
    // Squares with no building on them get a landmark so the district has a centre.
    const hubTaken = locations.some((location) => Math.hypot(location.position[0] - district.hub[0], location.position[1] - district.hub[1]) < 0.5)
    if (!hubTaken) {
      const [hx, hz] = district.hub
      const square = new THREE.Mesh(track(new THREE.CylinderGeometry(3.2, 3.4, 0.16, 48)), m.charcoal)
      square.position.set(hx, 0.08, hz)
      square.receiveShadow = true
      root.add(square)
      const obelisk = new THREE.Mesh(track(new THREE.CylinderGeometry(0.15, 0.5, 5, 4)), m.gold)
      obelisk.position.set(hx, 2.6, hz)
      obelisk.castShadow = true
      root.add(obelisk)
      landmarks.push({ x: hx, z: hz })
    }
  })
  const pillarMesh = new THREE.InstancedMesh(track(new THREE.BoxGeometry(0.55, 4, 0.55)), m.graphite, gateParts.length)
  gateParts.forEach((part, i) => pillarMesh.setMatrixAt(i, part))
  pillarMesh.castShadow = true
  const lintelMesh = new THREE.InstancedMesh(track(new THREE.BoxGeometry((CITY.avenueWidth / 2 + 0.9) * 2 + 0.8, 0.3, 0.4)), m.gold, lintels.length)
  lintels.forEach((part, i) => lintelMesh.setMatrixAt(i, part))
  lintelMesh.castShadow = true
  const signMaterial = own(new THREE.MeshBasicMaterial({ color: palette.teal }))
  const signMesh = new THREE.InstancedMesh(track(new THREE.BoxGeometry((CITY.avenueWidth / 2 + 0.9) * 2 - 0.6, 0.08, 0.42)), signMaterial, lintels.length)
  lintels.forEach((part, i) => signMesh.setMatrixAt(i, part.clone().multiply(new THREE.Matrix4().makeTranslation(0, -0.22, 0))))
  root.add(pillarMesh, lintelMesh, signMesh)

  // ---------- Hedges between districts ----------
  const hedgeSpots: { x: number; z: number; angle: number }[] = []
  const boundaries = [...districts.flatMap((district) => (district.sector ? [district.sector[0] - 1, district.sector[1] + 1] : [])), parkSector[0] - 1, parkSector[1] + 1]
  const uniqueBoundaries = [...new Set(boundaries.map((a) => ((Math.round(a) % 360) + 360) % 360))]
  uniqueBoundaries.forEach((a) => {
    for (let r = bandIn + 1.5; r < bandOut - 1; r += 1.9) hedgeSpots.push({ x: Math.cos(rad(a)) * r, z: Math.sin(rad(a)) * r, angle: -rad(a) })
  })
  const hedges = new THREE.InstancedMesh(track(new THREE.BoxGeometry(1.7, 0.7, 0.7)), m.foliage, hedgeSpots.length)
  hedgeSpots.forEach(({ x, z, angle }, i) => {
    quat.setFromAxisAngle(up, angle)
    matrix.compose(new THREE.Vector3(x, 0.35, z), quat, scale.set(1, 1, 1))
    hedges.setMatrixAt(i, matrix)
  })
  hedges.castShadow = options.quality === 'high'
  root.add(hedges)

  // ---------- Future development plots ----------
  const stakes: THREE.Matrix4[] = []
  futurePlots.forEach(({ position: [x, z], radius }) => {
    const yaw = Math.atan2(-x, -z)
    const pad = new THREE.Mesh(track(new THREE.BoxGeometry(radius * 2, 0.1, radius * 2)), m.charcoal)
    pad.position.set(x, 0.06, z)
    pad.rotation.y = yaw
    pad.receiveShadow = true
    root.add(pad)
    quat.setFromAxisAngle(up, yaw)
    for (let i = 0; i < 12; i += 1) {
      // Survey stakes around the edge of the plot
      const side = Math.floor(i / 3)
      const t = ((i % 3) + 0.5) / 3
      const local = [
        [-radius + t * radius * 2, -radius],
        [radius, -radius + t * radius * 2],
        [radius - t * radius * 2, radius],
        [-radius, radius - t * radius * 2],
      ][side]
      const offset = new THREE.Vector3(local[0], 0.35, local[1]).applyQuaternion(quat)
      stakes.push(new THREE.Matrix4().makeTranslation(x + offset.x, offset.y, z + offset.z))
    }
  })
  if (stakes.length) {
    const stakeMesh = new THREE.InstancedMesh(track(new THREE.BoxGeometry(0.12, 0.7, 0.12)), m.gold, stakes.length)
    stakes.forEach((stake, i) => stakeMesh.setMatrixAt(i, stake))
    root.add(stakeMesh)
  }

  // ---------- Plazas and hover rings ----------
  const plazaRings = new Map<string, THREE.MeshBasicMaterial>()
  locations.forEach((location) => {
    const [x, z] = location.position
    const plaza = new THREE.Mesh(track(new THREE.CylinderGeometry(location.radius + 1.2, location.radius + 1.4, 0.14, 64)), m.charcoal)
    plaza.position.set(x, 0.07, z)
    plaza.receiveShadow = true
    root.add(plaza)
    const ringMaterial = own(new THREE.MeshBasicMaterial({ color: palette.gold, transparent: true, opacity: 0.18, depthWrite: false }))
    const ring = new THREE.Mesh(track(new THREE.RingGeometry(location.radius + 1.25, location.radius + 1.55, 96)), ringMaterial)
    ring.rotation.x = -Math.PI / 2
    ring.position.set(x, 0.16, z)
    root.add(ring)
    plazaRings.set(location.id, ringMaterial)
  })

  // ---------- Lamps ----------
  const poles = new THREE.InstancedMesh(track(new THREE.CylinderGeometry(0.06, 0.08, 1.8, 6)), m.graphite, lampSpots.length)
  const heads = new THREE.InstancedMesh(track(new THREE.SphereGeometry(0.16, 10, 8)), m.lampGlow, lampSpots.length)
  lampSpots.forEach(([x, z], i) => {
    matrix.makeTranslation(x, 0.9, z)
    poles.setMatrixAt(i, matrix)
    matrix.makeTranslation(x, 1.9, z)
    heads.setMatrixAt(i, matrix)
  })
  root.add(poles, heads)

  // ---------- Lawns and trees ----------
  const lawnGeometry = track(new THREE.CircleGeometry(1, 48))
  cityLawns.forEach(([x, z, r]) => {
    const lawn = new THREE.Mesh(lawnGeometry, m.lawn)
    lawn.rotation.x = -Math.PI / 2
    lawn.position.set(x, 0.03, z)
    lawn.scale.setScalar(r)
    lawn.receiveShadow = true
    root.add(lawn)
  })

  const segments = roads.map(({ from, to, kind }) => [from[0], from[1], to[0], to[1], roadWidth(kind) / 2 + 1.4] as const)
  const blocked = (x: number, z: number) => {
    const d = Math.hypot(x, z)
    if (d > R - 2.2 || d < CITY.welcomePlaza + 1.5) return true
    if (Math.abs(d - CITY.ringRoad) < CITY.ringWidth / 2 + 1.6) return true
    if (locations.some((location) => Math.hypot(x - location.position[0], z - location.position[1]) < location.radius + 2.6)) return true
    if (futurePlots.some((plot) => Math.hypot(x - plot.position[0], z - plot.position[1]) < plot.radius * 1.45 + 1)) return true
    if (districts.some((district) => Math.hypot(x - district.hub[0], z - district.hub[1]) < 4.5)) return true
    if (uniqueBoundaries.some((a) => Math.abs(((angleOf([x, z]) - a + 540) % 360) - 180) * (Math.PI / 180) * d < 1.6)) return true
    return segments.some(([ax, az, bx, bz, clearance]) => distanceToSegment(x, z, ax, az, bx, bz) < clearance)
  }
  const treeTarget = options.quality === 'high' ? 300 : 140
  const trees = new THREE.InstancedMesh(track(new THREE.ConeGeometry(0.75, 2.4, 6)), m.foliage, treeTarget)
  trees.castShadow = options.quality === 'high'
  let placed = 0
  const plant = (x: number, z: number, size = 1) => {
    if (placed >= treeTarget || blocked(x, z)) return false
    const s = (0.6 + random() * 0.9) * size
    quat.setFromAxisAngle(up, random() * Math.PI)
    matrix.compose(new THREE.Vector3(x, 1.2 * s, z), quat, scale.set(s, s, s))
    trees.setMatrixAt(placed, matrix)
    placed += 1
    return true
  }
  // The park is densest; district edges get scattered trees; CBD lawns get a ring of trees each.
  const scatter = (quota: number, pick: () => [number, number], size = 1) => {
    let count = 0
    for (let attempt = 0; attempt < quota * 30 && count < quota; attempt += 1) if (plant(...pick(), size)) count += 1
  }
  scatter(Math.round(treeTarget * 0.4), () => {
    const a = parkSector[0] + random() * (parkSector[1] - parkSector[0])
    return polar(bandIn + random() * (bandOut - bandIn), a)
  }, 1.15)
  cityLawns.forEach(([x, z, r]) => {
    for (let i = 0; i < 7; i += 1) {
      const a = (i / 7) * Math.PI * 2 + random() * 0.3
      plant(x + Math.cos(a) * (r - 0.8), z + Math.sin(a) * (r - 0.8), 0.8)
    }
  })
  scatter(treeTarget - placed, () => {
    const a = random() * 360
    if (inSector(a, parkSector)) return [0, 0]
    return polar(bandIn + Math.sqrt(random()) * (bandOut - bandIn), a)
  }, 0.9)
  trees.count = placed
  root.add(trees)

  // ---------- Drifting particles ----------
  const particleCount = options.quality === 'high' ? 380 : 150
  const particlePositions = new Float32Array(particleCount * 3)
  const particleSeeds = new Float32Array(particleCount)
  for (let i = 0; i < particleCount; i += 1) {
    const a = random() * Math.PI * 2
    const radius = Math.sqrt(random()) * (R + 6)
    particlePositions.set([Math.cos(a) * radius, 1 + random() * 18, Math.sin(a) * radius], i * 3)
    particleSeeds[i] = random()
  }
  const particleGeometry = track(new THREE.BufferGeometry())
  particleGeometry.setAttribute('position', new THREE.BufferAttribute(particlePositions, 3))
  const particleMaterial = own(new THREE.PointsMaterial({ color: palette.gold, size: 0.12, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }))
  root.add(new THREE.Points(particleGeometry, particleMaterial))

  // ---------- Data pulses along avenues and streets ----------
  const pulseGeometry = track(new THREE.SphereGeometry(0.22, 10, 8))
  const pulseMaterial = own(new THREE.MeshBasicMaterial({ color: palette.teal }))
  const pulses = roads
    .filter((road) => road.kind !== 'lane')
    .flatMap(({ from, to }, index) =>
      [0, 0.5].map((offset) => {
        const mesh = new THREE.Mesh(pulseGeometry, pulseMaterial)
        root.add(mesh)
        return { mesh, segment: [from[0], from[1], to[0], to[1]] as const, offset: offset + index * 0.13 }
      }),
    )

  // ---------- Landmark halos on district squares ----------
  const haloMaterial = own(new THREE.MeshBasicMaterial({ color: palette.teal, transparent: true, opacity: 0.8, depthWrite: false }))
  const haloGeometry = track(new THREE.TorusGeometry(1.2, 0.06, 8, 64))
  const halos = landmarks.map(({ x, z }) => {
    const halo = new THREE.Mesh(haloGeometry, haloMaterial)
    halo.position.set(x, 4.6, z)
    halo.rotation.x = Math.PI / 2
    root.add(halo)
    return halo
  })

  const placePulses = (time: number) => {
    pulses.forEach(({ mesh, segment: [ax, az, bx, bz], offset }) => {
      const t = (time * 0.1 + offset) % 1
      mesh.position.set(ax + (bx - ax) * t, 0.35, az + (bz - az) * t)
    })
  }
  placePulses(0)

  const update = (time: number) => {
    if (options.reducedMotion) return
    placePulses(time)
    halos.forEach((halo, i) => {
      halo.rotation.x = Math.PI / 2 + Math.sin(time * 0.6 + i) * 0.2
      halo.rotation.z = time * 0.4
    })
    const attr = particleGeometry.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < particleCount; i += 1) {
      let y = attr.getY(i) + 0.006 + particleSeeds[i] * 0.006
      if (y > 20) y = 1
      attr.setY(i, y)
    }
    attr.needsUpdate = true
  }

  return {
    root,
    plazaRings,
    update,
    dispose: () => {
      geometries.forEach((geometry) => geometry.dispose())
      materials.forEach((material) => material.dispose())
    },
  }
}

