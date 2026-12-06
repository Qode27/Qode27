import * as THREE from 'three'
import { hubs, islands, worldPaths, type WorldLocation } from '../locations'
import { palette, type SharedMaterials } from './materials'

/** Main island radius (kept for camera fitting and minimap scale). */
export const ISLAND_RADIUS = 36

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

const LAWNS: [number, number, number][] = [
  [10, 2, 5],
  [-8, 2, 6],
  [-3, -10, 4.5],
  [12, -17, 4],
  [-10, 22, 4.5],
  [24, -16, 3.5],
  [52, -62, 3.5],
  [38, -66, 3],
]

export function createEnvironment(locations: WorldLocation[], m: SharedMaterials, options: Options): Environment {
  const root = new THREE.Group()
  const geometries: THREE.BufferGeometry[] = []
  const materials: THREE.Material[] = []
  const track = <T extends THREE.BufferGeometry>(g: T) => {
    geometries.push(g)
    return g
  }
  const random = seeded(27)
  const matrix = new THREE.Matrix4()
  const quat = new THREE.Quaternion()
  const scale = new THREE.Vector3()
  const up = new THREE.Vector3(0, 1, 0)

  // ---------- Islands ----------
  const rockData: { cx: number; cz: number; angle: number; radius: number; y: number; size: number }[] = []
  islands.forEach((island) => {
    const [cx, cz] = island.center
    const r = island.radius
    const top = new THREE.Mesh(track(new THREE.CylinderGeometry(r, r - 1.5, 2.4, 96)), m.stone)
    top.position.set(cx, -1.2, cz)
    top.receiveShadow = true
    root.add(top)

    const depth = r * 0.85
    const underside = new THREE.Mesh(track(new THREE.ConeGeometry(r - 1.5, depth, 48, 4)), m.rock)
    underside.rotation.x = Math.PI
    underside.position.set(cx, -2.4 - depth / 2, cz)
    const positions = underside.geometry.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < positions.count; i += 1) {
      if (positions.getY(i) < depth / 2 - 0.1) {
        const jitter = 0.82 + random() * 0.36
        positions.setX(i, positions.getX(i) * jitter)
        positions.setZ(i, positions.getZ(i) * jitter)
      }
    }
    underside.geometry.computeVertexNormals()
    root.add(underside)

    const rim = new THREE.Mesh(track(new THREE.TorusGeometry(r, 0.12, 8, 160)), m.gold)
    rim.rotation.x = Math.PI / 2
    rim.position.set(cx, 0.02, cz)
    root.add(rim)

    const rockCount = island.id === 'main' ? 9 : 4
    for (let i = 0; i < rockCount; i += 1) {
      rockData.push({ cx, cz, angle: (i / rockCount) * Math.PI * 2 + random(), radius: r + 6 + random() * 8, y: -4 - random() * 10, size: 0.6 + random() * (r / 20) })
    }
  })
  const rocks = new THREE.InstancedMesh(track(new THREE.DodecahedronGeometry(1, 0)), m.rock, rockData.length)
  root.add(rocks)

  // ---------- Plazas and hover rings ----------
  const plazaRings = new Map<string, THREE.MeshBasicMaterial>()
  locations.forEach((location) => {
    const [x, z] = location.position
    const plaza = new THREE.Mesh(track(new THREE.CylinderGeometry(location.radius + 1.2, location.radius + 1.4, 0.14, 64)), m.charcoal)
    plaza.position.set(x, 0.07, z)
    plaza.receiveShadow = true
    root.add(plaza)
    const ringMaterial = new THREE.MeshBasicMaterial({ color: palette.gold, transparent: true, opacity: 0.18, depthWrite: false })
    materials.push(ringMaterial)
    const ring = new THREE.Mesh(track(new THREE.RingGeometry(location.radius + 1.25, location.radius + 1.55, 96)), ringMaterial)
    ring.rotation.x = -Math.PI / 2
    ring.position.set(x, 0.16, z)
    root.add(ring)
    plazaRings.set(location.id, ringMaterial)
  })

  // ---------- Walkways, bridge, and lamps ----------
  const paths = worldPaths()
  const lampSpots: [number, number][] = []
  paths.forEach(({ from: [ax, az], to: [bx, bz], bridge }) => {
    const length = Math.hypot(bx - ax, bz - az)
    const angle = Math.atan2(bx - ax, bz - az)
    const midX = (ax + bx) / 2
    const midZ = (az + bz) / 2
    if (bridge) {
      const deck = new THREE.Mesh(track(new THREE.BoxGeometry(2.6, 0.5, length + 3)), m.graphite)
      deck.position.set(midX, -0.2, midZ)
      deck.rotation.y = angle
      deck.castShadow = true
      deck.receiveShadow = true
      root.add(deck)
      ;[-1, 1].forEach((side) => {
        const rail = new THREE.Mesh(track(new THREE.BoxGeometry(0.12, 0.12, length + 3)), m.gold)
        rail.position.set(midX + Math.cos(angle) * 1.25 * side, 0.85, midZ - Math.sin(angle) * 1.25 * side)
        rail.rotation.y = angle
        root.add(rail)
      })
      // Posts along the bridge
      const postCount = Math.floor(length / 2.2)
      for (let i = 0; i <= postCount; i += 1) {
        const t = i / postCount
        ;[-1, 1].forEach((side) => {
          const post = new THREE.Mesh(track(new THREE.BoxGeometry(0.1, 0.8, 0.1)), m.gold)
          post.position.set(ax + (bx - ax) * t + Math.cos(angle) * 1.25 * side, 0.45, az + (bz - az) * t - Math.sin(angle) * 1.25 * side)
          root.add(post)
        })
      }
      return
    }
    const path = new THREE.Mesh(track(new THREE.BoxGeometry(1.8, 0.06, length)), m.path)
    path.position.set(midX, 0.03, midZ)
    path.rotation.y = angle
    path.receiveShadow = true
    root.add(path)
    const nx = (bz - az) / length
    const nz = -(bx - ax) / length
    for (let d = 7; d < length - 6; d += 5) {
      const t = d / length
      const side = Math.round(d / 5) % 2 === 0 ? 1 : -1
      lampSpots.push([ax + (bx - ax) * t + nx * 1.5 * side, az + (bz - az) * t + nz * 1.5 * side])
    }
  })

  const poles = new THREE.InstancedMesh(track(new THREE.CylinderGeometry(0.06, 0.08, 1.8, 6)), m.graphite, lampSpots.length)
  const heads = new THREE.InstancedMesh(track(new THREE.SphereGeometry(0.16, 10, 8)), m.lampGlow, lampSpots.length)
  lampSpots.forEach(([x, z], i) => {
    matrix.makeTranslation(x, 0.9, z)
    poles.setMatrixAt(i, matrix)
    matrix.makeTranslation(x, 1.9, z)
    heads.setMatrixAt(i, matrix)
  })
  root.add(poles, heads)

  // ---------- Solutions district landmark ----------
  const [lx, lz] = hubs.solutions
  const obelisk = new THREE.Mesh(track(new THREE.CylinderGeometry(0.15, 0.55, 6, 4)), m.gold)
  obelisk.position.set(lx, 3, lz)
  obelisk.castShadow = true
  root.add(obelisk)
  const haloMaterial = new THREE.MeshBasicMaterial({ color: palette.teal, transparent: true, opacity: 0.8, depthWrite: false })
  materials.push(haloMaterial)
  const halo = new THREE.Mesh(track(new THREE.TorusGeometry(1.3, 0.06, 8, 64)), haloMaterial)
  halo.position.set(lx, 5.2, lz)
  root.add(halo)
  const base = new THREE.Mesh(track(new THREE.CylinderGeometry(2.4, 2.6, 0.2, 48)), m.charcoal)
  base.position.set(lx, 0.1, lz)
  root.add(base)

  // ---------- Lawns and trees ----------
  const lawnGeometry = track(new THREE.CircleGeometry(1, 48))
  LAWNS.forEach(([x, z, r]) => {
    const lawn = new THREE.Mesh(lawnGeometry, m.lawn)
    lawn.rotation.x = -Math.PI / 2
    lawn.position.set(x, 0.02, z)
    lawn.scale.setScalar(r)
    lawn.receiveShadow = true
    root.add(lawn)
  })

  const segments = paths.map(({ from, to }) => [from[0], from[1], to[0], to[1]] as const)
  const treeTarget = options.quality === 'high' ? 190 : 90
  const area = islands.reduce((sum, island) => sum + island.radius ** 2, 0)
  const trees = new THREE.InstancedMesh(track(new THREE.ConeGeometry(0.75, 2.4, 6)), m.foliage, treeTarget)
  trees.castShadow = options.quality === 'high'
  let placed = 0
  islands.forEach((island) => {
    const quota = Math.round((treeTarget * island.radius ** 2) / area)
    let count = 0
    let attempts = 0
    while (count < quota && placed < treeTarget && attempts < quota * 40) {
      attempts += 1
      const a = random() * Math.PI * 2
      const radius = Math.sqrt(random()) * (island.radius - 2.5)
      const x = island.center[0] + Math.cos(a) * radius
      const z = island.center[1] + Math.sin(a) * radius
      const nearBuilding = locations.some((location) => Math.hypot(x - location.position[0], z - location.position[1]) < location.radius + 2.6)
      const nearPath = segments.some(([ax, az, bx, bz]) => distanceToSegment(x, z, ax, az, bx, bz) < 2.4)
      const nearHub = Math.hypot(x - lx, z - lz) < 4
      if (nearBuilding || nearPath || nearHub) continue
      const s = 0.6 + random() * 0.9
      quat.setFromAxisAngle(up, random() * Math.PI)
      matrix.compose(new THREE.Vector3(x, 1.2 * s, z), quat, scale.set(s, s, s))
      trees.setMatrixAt(placed, matrix)
      placed += 1
      count += 1
    }
  })
  trees.count = placed
  root.add(trees)

  // ---------- Drifting particles ----------
  const particleCount = options.quality === 'high' ? 320 : 130
  const particlePositions = new Float32Array(particleCount * 3)
  const particleSeeds = new Float32Array(particleCount)
  for (let i = 0; i < particleCount; i += 1) {
    const island = islands[i % 3 === 0 ? 1 : 0]
    const a = random() * Math.PI * 2
    const radius = Math.sqrt(random()) * (island.radius + 8)
    particlePositions.set([island.center[0] + Math.cos(a) * radius, 1 + random() * 18, island.center[1] + Math.sin(a) * radius], i * 3)
    particleSeeds[i] = random()
  }
  const particleGeometry = track(new THREE.BufferGeometry())
  particleGeometry.setAttribute('position', new THREE.BufferAttribute(particlePositions, 3))
  const particleMaterial = new THREE.PointsMaterial({ color: palette.gold, size: 0.12, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending })
  materials.push(particleMaterial)
  root.add(new THREE.Points(particleGeometry, particleMaterial))

  // ---------- Data pulses along every walkway ----------
  const pulseGeometry = track(new THREE.SphereGeometry(0.22, 10, 8))
  const pulseMaterial = new THREE.MeshBasicMaterial({ color: palette.teal })
  materials.push(pulseMaterial)
  const pulses = segments.flatMap((segment, index) =>
    [0, 0.5].map((offset) => {
      const mesh = new THREE.Mesh(pulseGeometry, pulseMaterial)
      root.add(mesh)
      return { mesh, segment, offset: offset + index * 0.13 }
    }),
  )

  const placeRocks = (time: number) => {
    rockData.forEach((rock, i) => {
      const a = rock.angle + time * 0.01
      quat.setFromAxisAngle(new THREE.Vector3(0.3, 1, 0.2).normalize(), time * 0.05 + i)
      matrix.compose(
        new THREE.Vector3(rock.cx + Math.cos(a) * rock.radius, rock.y + Math.sin(time * 0.4 + i) * 0.6, rock.cz + Math.sin(a) * rock.radius),
        quat,
        scale.setScalar(rock.size),
      )
      rocks.setMatrixAt(i, matrix)
    })
    rocks.instanceMatrix.needsUpdate = true
  }

  const placePulses = (time: number) => {
    pulses.forEach(({ mesh, segment: [ax, az, bx, bz], offset }) => {
      const t = (time * 0.12 + offset) % 1
      mesh.position.set(ax + (bx - ax) * t, 0.35, az + (bz - az) * t)
    })
  }

  placeRocks(0)
  placePulses(0)

  const update = (time: number) => {
    if (options.reducedMotion) return
    placeRocks(time)
    placePulses(time)
    halo.rotation.x = Math.PI / 2 + Math.sin(time * 0.6) * 0.2
    halo.rotation.z = time * 0.4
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
