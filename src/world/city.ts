/**
 * The city plan: one continuous landmass with a ring road, avenues out to each district, and
 * district sectors around a central business district. Buildings, roads, parks, and future plots
 * are all placed against these numbers, so the 3D scene, the minimap, and the 2D map agree.
 *
 * Angles are degrees on the ground plane, measured with (cos a, sin a) mapping to (x, z).
 */

export type DistrictId = 'cbd' | 'healthcare' | 'hr' | 'automotive' | 'pharma' | 'innovation'

export type District = {
  id: DistrictId
  name: string
  /** Short name painted on gates and map sectors. */
  label: string
  /** Where the district's avenue ends: its main square. */
  hub: [number, number]
  /** Angular extent of the district's sector outside the ring road. The CBD has none: it fills the ring. */
  sector?: [number, number]
  /** Paving tint, kept subtle so districts read as one city. */
  tint: string
}

/** City boundary, ring road, and road widths, in world units. */
export const CITY = {
  radius: 66,
  ringRoad: 34,
  ringWidth: 2.8,
  avenueWidth: 2.4,
  streetWidth: 1.6,
  /** Paved welcome plaza around Headquarters. */
  welcomePlaza: 11.5,
}

export const polar = (radius: number, degrees: number): [number, number] => {
  const a = (degrees * Math.PI) / 180
  return [Math.round(radius * Math.cos(a) * 10) / 10, Math.round(radius * Math.sin(a) * 10) / 10]
}

export const angleOf = ([x, z]: [number, number]) => {
  const a = (Math.atan2(z, x) * 180) / Math.PI
  return a < 0 ? a + 360 : a
}

export const districts: District[] = [
  { id: 'cbd', name: 'Central business district', label: 'Central business district', hub: [0, 0], tint: '#1d1d21' },
  { id: 'healthcare', name: 'Healthcare district', label: 'Healthcare', hub: polar(47, 15), sector: [-6, 38], tint: '#18201f' },
  { id: 'hr', name: 'Human resources district', label: 'Human resources', hub: polar(47, 62), sector: [40, 85], tint: '#1c1c22' },
  { id: 'automotive', name: 'Automotive district', label: 'Automotive', hub: polar(47, 109), sector: [87, 132], tint: '#211e1a' },
  { id: 'pharma', name: 'Pharmaceutical district', label: 'Pharmaceutical', hub: polar(48, 156), sector: [134, 182], tint: '#17201d' },
  { id: 'innovation', name: 'Innovation and future district', label: 'Innovation and future', hub: polar(48, 205), sector: [184, 284], tint: '#1b1b20' },
]

export const districtById = (id: DistrictId) => districts.find((district) => district.id === id) as District

/** Open green space outside the ring road, between the innovation and healthcare districts. */
export const parkSector: [number, number] = [286, 352]

/** Lawns inside the ring, in the wedges between avenues. [x, z, radius] */
export const cityLawns: [number, number, number][] = [38.5, 85.5, 132.5, 180.5].map((a) => [...polar(21, a), 4.6] as [number, number, number])

/** Inner and outer radius of the district sectors. */
export const sectorBand = (): [number, number] => [CITY.ringRoad + CITY.ringWidth / 2 + 0.8, CITY.radius - 1.6]

/** Entrance gate for a district: on its avenue, just past the ring road. */
export function districtGate(district: District): { position: [number, number]; angle: number } {
  const angle = angleOf(district.hub)
  return { position: polar(CITY.ringRoad + CITY.ringWidth / 2 + 2.4, angle), angle }
}

/** Where a district's name sits on maps and over the 3D world: the outer middle of its sector. */
export function districtLabelPoint(district: District, inset = 5.5): [number, number] {
  if (!district.sector) return [0, CITY.welcomePlaza + 2.8]
  return polar(CITY.radius - inset, (district.sector[0] + district.sector[1]) / 2)
}

/** SVG path for an annular sector (x = world x, y = world z). */
export function sectorPath([from, to]: [number, number], inner: number, outer: number) {
  const [ax, az] = polar(outer, from)
  const [bx, bz] = polar(outer, to)
  const [cx, cz] = polar(inner, to)
  const [dx, dz] = polar(inner, from)
  const large = to - from > 180 ? 1 : 0
  return `M${ax} ${az} A${outer} ${outer} 0 ${large} 1 ${bx} ${bz} L${cx} ${cz} A${inner} ${inner} 0 ${large} 0 ${dx} ${dz} Z`
}
