/**
 * Data-driven world configuration. Each location is one building in the city.
 * Positions are world units on the ground plane (x, z), laid out against the city plan in
 * `city.ts`: the central business district inside the ring road, every other district outside it.
 */
import { CITY, angleOf, districtById, districts, type DistrictId } from './city'
import { constructionSites, enabledConstructionSites, type ConstructionSiteId } from './construction'

export type BuildingKind = 'hq' | 'hospital' | 'campus' | 'arcade' | 'labs' | 'gallery' | 'comms' | 'showroom' | 'pharmacy' | 'warehouse' | 'construction'

/** Finished buildings: products and places that exist today. */
export type BaseLocationId = 'hq' | 'hms' | 'hrms' | 'products' | 'labs' | 'showcase' | 'comms' | 'pharma' | 'inventory' | 'auto'

export type LocationId = BaseLocationId | ConstructionSiteId

export type WorldLocation = {
  id: LocationId
  name: string
  /** Display name of the district. */
  district: string
  districtId: DistrictId
  purpose: string
  kind: BuildingKind
  /** Ground position (x, z). */
  position: [number, number]
  /** Rotation of the building around Y, in degrees. The entrance faces +z at 0. */
  rotation: number
  /** Camera approach direction around the building, in degrees (0 = from +z). */
  viewAzimuth: number
  /** Footprint radius used for the plaza, hit area, and camera distance. */
  radius: number
  /** Short label for the dock and minimap. */
  short: string
  /** Construction sites are planned verticals, not finished products. */
  status?: 'complete' | 'construction'
}

type LocationSeed = Omit<WorldLocation, 'district' | 'rotation' | 'viewAzimuth'> & { rotation?: number; viewAzimuth?: number }

const degrees = (radians: number) => Math.round((radians * 180) / Math.PI)

/**
 * Every building faces the square it is reached from: its district square, or Headquarters for
 * the central district and for buildings that stand on their district square. The camera then
 * approaches from that street, turned slightly so the facade reads in three quarters.
 */
function orient(seed: LocationSeed): WorldLocation {
  const district = districtById(seed.districtId)
  const [x, z] = seed.position
  const onHub = Math.hypot(x - district.hub[0], z - district.hub[1]) < 0.5
  const [tx, tz] = seed.districtId === 'cbd' || onHub ? [0, 0] : district.hub
  const rotation = seed.rotation ?? degrees(Math.atan2(tx - x, tz - z))
  return { ...seed, district: district.name, rotation, viewAzimuth: seed.viewAzimuth ?? rotation + 25 }
}

const finishedLocations: WorldLocation[] = (
  [
    {
      id: 'hq',
      name: 'Qode27 Headquarters',
      districtId: 'cbd',
      purpose: 'Who we are, how we work, and what we build.',
      kind: 'hq',
      position: [0, 0],
      rotation: 45,
      viewAzimuth: 40,
      radius: 6.5,
      short: 'HQ',
    },
    {
      id: 'products',
      name: 'Product Arcade',
      districtId: 'cbd',
      purpose: 'Eight more industry platforms, each with a live demo.',
      kind: 'arcade',
      position: [9.5, -20.4],
      radius: 8,
      short: 'Products',
    },
    {
      id: 'showcase',
      name: 'Showcase Gallery',
      districtId: 'cbd',
      purpose: 'Live products, interactive demos, and the work behind them.',
      kind: 'gallery',
      position: [21.7, -5.8],
      radius: 7,
      short: 'Showcase',
    },
    {
      id: 'comms',
      name: 'Communication Hub',
      districtId: 'cbd',
      purpose: 'Talk to the team, message on WhatsApp, or book a demo.',
      kind: 'comms',
      position: [-9.5, -20.4],
      radius: 6,
      short: 'Contact',
    },
    {
      id: 'hms',
      name: 'Hospital Management',
      districtId: 'healthcare',
      purpose: 'Patient flow, clinical care, and billing in one system.',
      kind: 'hospital',
      position: [45.4, 12.2],
      radius: 7,
      short: 'HMS',
    },
    {
      id: 'hrms',
      name: 'HRMS',
      districtId: 'hr',
      purpose: 'People, attendance, approvals, and payroll visibility.',
      kind: 'campus',
      position: [22.1, 41.5],
      radius: 7,
      short: 'HRMS',
    },
    {
      id: 'auto',
      name: 'Auto showroom',
      districtId: 'automotive',
      purpose: 'A used car marketplace, live at auto.qode27.com.',
      kind: 'showroom',
      position: [-15.3, 44.4],
      radius: 6,
      short: 'Auto',
    },
    {
      id: 'pharma',
      name: 'Pharmacy store',
      districtId: 'pharma',
      purpose: 'An online pharmacy store, live at pharma.qode27.com.',
      kind: 'pharmacy',
      position: [-48.2, 9.9],
      radius: 5.5,
      short: 'Pharmacy store',
    },
    {
      id: 'inventory',
      name: 'Pharmacy Inventory',
      districtId: 'pharma',
      purpose: 'Stock, reordering, and expiry control, live at inventory.qode27.com.',
      kind: 'warehouse',
      position: [-39.6, 29.1],
      radius: 6.5,
      short: 'Inventory',
    },
    {
      id: 'labs',
      name: 'Innovation Labs',
      districtId: 'innovation',
      purpose: 'Custom software, SaaS, automation, design, and cloud engineering.',
      kind: 'labs',
      position: [-47.9, -10.8],
      radius: 6.5,
      short: 'Labs',
    },
  ] satisfies LocationSeed[]
).map(orient)

/** Enabled construction sites join the world as ordinary, enterable locations. */
const constructionLocations: WorldLocation[] = enabledConstructionSites.map((site) =>
  orient({
    id: site.id,
    name: site.name,
    districtId: site.districtId,
    purpose: site.description,
    kind: 'construction',
    position: site.position,
    rotation: site.rotation,
    viewAzimuth: site.viewAzimuth,
    radius: site.radius,
    short: site.short,
    status: 'construction',
  }),
)

export const worldLocations: WorldLocation[] = [...finishedLocations, ...constructionLocations]

/** Reserved plots for verticals that are not enabled yet. Shown as empty development pads, never named. */
export const futurePlots = constructionSites
  .filter((site) => !site.enabled)
  .map((site) => ({ id: site.id, districtId: site.districtId, position: site.position, radius: site.radius }))

export type Road = { from: [number, number]; to: [number, number]; kind: 'avenue' | 'street' | 'lane' }

/**
 * Every road except the ring: avenues from Headquarters to each district square, streets from a
 * square to each building, and a development lane linking the innovation district's sites and plots.
 */
export function cityRoads(): Road[] {
  const roads: Road[] = []
  districts.forEach((district) => {
    if (district.id !== 'cbd') roads.push({ from: [0, 0], to: district.hub, kind: 'avenue' })
  })
  // Sites and plots under development, in order around the city, joined by one lane.
  const developing = [
    ...constructionLocations.map((location) => location.position),
    ...futurePlots.map((plot) => plot.position),
  ].sort((a, b) => angleOf(a) - angleOf(b))
  worldLocations.forEach((location) => {
    if (location.id === 'hq') return
    const district = districtById(location.districtId)
    const [x, z] = location.position
    if (Math.hypot(x - district.hub[0], z - district.hub[1]) < 0.5) return
    // Only the first site on the lane gets its own street; the rest are reached along the lane.
    if (location.status === 'construction' && location.position !== developing[0]) return
    roads.push({ from: location.districtId === 'cbd' ? [0, 0] : district.hub, to: location.position, kind: 'street' })
  })
  for (let i = 1; i < developing.length; i += 1) roads.push({ from: developing[i - 1], to: developing[i], kind: 'lane' })
  return roads
}

export const roadWidth = (kind: Road['kind']) => (kind === 'avenue' ? CITY.avenueWidth : kind === 'street' ? CITY.streetWidth : CITY.streetWidth * 0.8)

export const locationById = (id: string | null | undefined) => worldLocations.find((location) => location.id === id)

export const isLocationId = (value: string | null | undefined): value is LocationId => Boolean(locationById(value))

/** The city's bounds on the ground plane, padded, as an SVG viewBox (x = world x, y = world z). */
export function mapViewBox(padding = 4) {
  const r = CITY.radius + padding
  return `${-r} ${-r} ${r * 2} ${r * 2}`
}

const distanceToSegment = (x: number, z: number, [ax, az]: [number, number], [bx, bz]: [number, number]) => {
  const dx = bx - ax
  const dz = bz - az
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)))
  return Math.hypot(x - (ax + t * dx), z - (az + t * dz))
}

/**
 * Development guard for the city plan: warns when a building or plot overlaps another, sits on a
 * road or the ring road, or does not fit inside the city.
 */
export function validateCityPlan() {
  const problems: string[] = []
  const roads = cityRoads()
  const items = [
    ...worldLocations.map((location) => ({ id: location.id as string, position: location.position, radius: location.radius })),
    ...futurePlots.map((plot) => ({ id: `plot:${plot.id}`, position: plot.position, radius: plot.radius })),
  ]
  items.forEach((item, index) => {
    const [x, z] = item.position
    const plaza = item.radius + 1.4
    const fromCenter = Math.hypot(x, z)
    if (fromCenter + plaza > CITY.radius - 1) problems.push(`${item.id} does not fit inside the city`)
    if (item.id !== 'hq' && Math.abs(fromCenter - CITY.ringRoad) < plaza + CITY.ringWidth / 2) problems.push(`${item.id} sits on the ring road`)
    items.slice(index + 1).forEach((other) => {
      if (Math.hypot(x - other.position[0], z - other.position[1]) < plaza + other.radius + 1.4 + 1) problems.push(`${item.id} overlaps ${other.id}`)
    })
    roads.forEach((road) => {
      const ends = [road.from, road.to].some(([px, pz]) => Math.abs(px - x) < 0.01 && Math.abs(pz - z) < 0.01)
      if (!ends && distanceToSegment(x, z, road.from, road.to) < plaza + roadWidth(road.kind) / 2) problems.push(`${item.id} sits on a road`)
    })
  })
  enabledConstructionSites.forEach((site) => {
    if (!site.description || site.applications.length === 0) problems.push(`${site.id} is enabled without a description or planned applications`)
  })
  return problems
}
