/**
 * Data-driven world configuration. Each location is one building on the island.
 * Positions are world units on the ground plane (x, z). The main island has radius 36; the
 * Solutions District islet sits beyond a bridge to the east.
 */
import { enabledConstructionSites, type ConstructionSiteId } from './construction'

export type BuildingKind = 'hq' | 'hospital' | 'campus' | 'arcade' | 'labs' | 'gallery' | 'comms' | 'showroom' | 'pharmacy' | 'warehouse' | 'construction'

/** Finished buildings: products and places that exist today. */
export type BaseLocationId = 'hq' | 'hms' | 'hrms' | 'products' | 'labs' | 'showcase' | 'comms' | 'pharma' | 'inventory' | 'auto'

export type LocationId = BaseLocationId | ConstructionSiteId

export type IslandId = 'main' | 'solutions'

export type WorldLocation = {
  id: LocationId
  name: string
  district: string
  purpose: string
  kind: BuildingKind
  /** Ground position (x, z). */
  position: [number, number]
  /** Rotation of the building around Y, in degrees. */
  rotation: number
  /** Camera approach direction around the building, in degrees (0 = from +z). */
  viewAzimuth: number
  /** Footprint radius used for the plaza, hit area, and camera distance. */
  radius: number
  /** Short label for the dock and minimap. */
  short: string
  island: IslandId
  /** Construction sites are planned verticals, not finished products. */
  status?: 'complete' | 'construction'
}

const finishedLocations: WorldLocation[] = [
  {
    id: 'hq',
    name: 'Qode27 Headquarters',
    district: 'Central plaza',
    purpose: 'Who we are, how we work, and what we build.',
    kind: 'hq',
    position: [0, 0],
    rotation: 45,
    viewAzimuth: 40,
    radius: 6.5,
    short: 'HQ',
    island: 'main',
  },
  {
    id: 'hms',
    name: 'Hospital Management',
    district: 'Product district',
    purpose: 'Patient flow, clinical care, and billing in one system.',
    kind: 'hospital',
    position: [17, -7],
    rotation: 20,
    viewAzimuth: 70,
    radius: 7,
    short: 'HMS',
    island: 'main',
  },
  {
    id: 'hrms',
    name: 'HRMS',
    district: 'Product district',
    purpose: 'People, attendance, approvals, and payroll visibility.',
    kind: 'campus',
    position: [18, 10],
    rotation: 60,
    viewAzimuth: 80,
    radius: 7,
    short: 'HRMS',
    island: 'main',
  },
  {
    id: 'products',
    name: 'Product Arcade',
    district: 'Product district',
    purpose: 'Eight more industry platforms, each with a live demo.',
    kind: 'arcade',
    position: [5, 23],
    rotation: 0,
    viewAzimuth: 20,
    radius: 8,
    short: 'Products',
    island: 'main',
  },
  {
    id: 'labs',
    name: 'Innovation Labs',
    district: 'Engineering quarter',
    purpose: 'Custom software, SaaS, automation, design, and cloud engineering.',
    kind: 'labs',
    position: [-17, -11],
    rotation: -30,
    viewAzimuth: -20,
    radius: 6.5,
    short: 'Labs',
    island: 'main',
  },
  {
    id: 'showcase',
    name: 'Showcase Gallery',
    district: 'Engineering quarter',
    purpose: 'Live products, interactive demos, and the work behind them.',
    kind: 'gallery',
    position: [-19, 11],
    rotation: 60,
    viewAzimuth: -60,
    radius: 7,
    short: 'Showcase',
    island: 'main',
  },
  {
    id: 'comms',
    name: 'Communication Hub',
    district: 'North gate',
    purpose: 'Talk to the team, message on WhatsApp, or book a demo.',
    kind: 'comms',
    position: [2, -22],
    rotation: 0,
    viewAzimuth: 10,
    radius: 6,
    short: 'Contact',
    island: 'main',
  },
  {
    id: 'pharma',
    name: 'Pharmacy store',
    district: 'Solutions district',
    purpose: 'An online pharmacy store, live at pharma.qode27.com.',
    kind: 'pharmacy',
    position: [32, -56],
    rotation: 35,
    viewAzimuth: 30,
    radius: 5.5,
    short: 'Pharmacy store',
    island: 'solutions',
  },
  {
    id: 'inventory',
    name: 'Pharmacy Inventory',
    district: 'Solutions district',
    purpose: 'Stock, reordering, and expiry control, live at inventory.qode27.com.',
    kind: 'warehouse',
    position: [45, -67],
    rotation: 45,
    viewAzimuth: 50,
    radius: 6.5,
    short: 'Inventory',
    island: 'solutions',
  },
  {
    id: 'auto',
    name: 'Auto showroom',
    district: 'Solutions district',
    purpose: 'A used car marketplace, live at auto.qode27.com.',
    kind: 'showroom',
    position: [53, -50],
    rotation: 60,
    viewAzimuth: 70,
    radius: 6,
    short: 'Auto',
    island: 'solutions',
  },
]

/** Enabled construction sites join the world as ordinary, enterable locations. */
const constructionLocations: WorldLocation[] = enabledConstructionSites.map((site) => ({
  id: site.id,
  name: site.name,
  district: site.district,
  purpose: site.description,
  kind: 'construction',
  position: site.position,
  rotation: site.rotation,
  viewAzimuth: site.viewAzimuth,
  radius: site.radius,
  short: site.short,
  island: site.island,
  status: 'construction',
}))

export const worldLocations: WorldLocation[] = [...finishedLocations, ...constructionLocations]

export type Island = { id: IslandId; name: string; center: [number, number]; radius: number }

/** The main island and the Solutions District islet, joined by a bridge. */
export const islands: Island[] = [
  { id: 'main', name: 'Qode27 island', center: [0, 0], radius: 36 },
  { id: 'solutions', name: 'Solutions district', center: [43, -57], radius: 20 },
]

/** Bridge from the main island's edge to the islet's edge. */
export const bridge = { from: [21.6, -28.8] as [number, number], to: [31, -41] as [number, number] }

/** Where paths fan out on each island. */
export const hubs: Record<IslandId, [number, number]> = { main: [0, 0], solutions: [43, -57] }

/** Every walkway on the map: hub spokes, the approach to the bridge, and the bridge itself. */
export function worldPaths() {
  const spokes = worldLocations.map((location) => ({ from: hubs[location.island], to: location.position, bridge: false }))
  return [
    ...spokes.filter(({ from, to }) => from[0] !== to[0] || from[1] !== to[1]),
    { from: hubs.main, to: bridge.from, bridge: false },
    { from: bridge.from, to: bridge.to, bridge: true },
    { from: bridge.to, to: hubs.solutions, bridge: false },
  ]
}

export const locationById = (id: string | null | undefined) => worldLocations.find((location) => location.id === id)

export const isLocationId = (value: string | null | undefined): value is LocationId => Boolean(locationById(value))

/** Bounds of all islands on the ground plane, padded, as an SVG viewBox (x = world x, y = world z). */
export function mapViewBox(padding = 4) {
  const minX = Math.min(...islands.map((island) => island.center[0] - island.radius)) - padding
  const maxX = Math.max(...islands.map((island) => island.center[0] + island.radius)) + padding
  const minZ = Math.min(...islands.map((island) => island.center[1] - island.radius)) - padding
  const maxZ = Math.max(...islands.map((island) => island.center[1] + island.radius)) + padding
  return `${minX} ${minZ} ${maxX - minX} ${maxZ - minZ}`
}

/**
 * Development guard for new construction sites: warns when an enabled site overlaps another
 * building's plaza, crosses a walkway, or does not fit on its island.
 */
export function validateConstructionPlacement() {
  const problems: string[] = []
  const paths = worldPaths()
  constructionLocations.forEach((site) => {
    const [x, z] = site.position
    const plaza = site.radius + 1.4
    const island = islands.find((item) => item.id === site.island)
    if (island && Math.hypot(x - island.center[0], z - island.center[1]) + plaza > island.radius) problems.push(`${site.id} does not fit on island "${island.id}"`)
    worldLocations.forEach((other) => {
      if (other.id === site.id) return
      if (Math.hypot(x - other.position[0], z - other.position[1]) < plaza + other.radius + 1.4) problems.push(`${site.id} overlaps ${other.id}`)
    })
    paths.forEach(({ from: [ax, az], to: [bx, bz] }) => {
      if ((bx === x && bz === z) || (ax === x && az === z)) return
      const dx = bx - ax
      const dz = bz - az
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)))
      if (Math.hypot(x - (ax + t * dx), z - (az + t * dz)) < plaza + 0.9) problems.push(`${site.id} sits on a walkway`)
    })
  })
  constructionLocations.forEach((site) => {
    const config = enabledConstructionSites.find((item) => item.id === site.id)
    if (config && (!config.description || config.applications.length === 0)) problems.push(`${site.id} is enabled without a description or planned applications`)
  })
  return problems
}
