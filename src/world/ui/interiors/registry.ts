import { createElement, type ReactNode } from 'react'
import type { BaseLocationId, LocationId } from '../../locations'
import ConstructionInterior from './ConstructionInterior'
import ArcadeInterior from './ArcadeInterior'
import CommsInterior from './CommsInterior'
import HqInterior from './HqInterior'
import LabsInterior from './LabsInterior'
import ProductInterior from './ProductInterior'
import ShowcaseInterior from './ShowcaseInterior'
import SolutionInterior from './SolutionInterior'

/** Which interior each finished building opens into. */
const interiors: Record<BaseLocationId, () => ReactNode> = {
  hq: () => createElement(HqInterior),
  hms: () => createElement(ProductInterior, { slug: 'healthcare-management' }),
  hrms: () => createElement(ProductInterior, { slug: 'hrms' }),
  products: () => createElement(ArcadeInterior),
  labs: () => createElement(LabsInterior),
  showcase: () => createElement(ShowcaseInterior),
  comms: () => createElement(CommsInterior),
  pharma: () => createElement(SolutionInterior, { slug: 'pharma' }),
  inventory: () => createElement(SolutionInterior, { slug: 'inventory' }),
  auto: () => createElement(SolutionInterior, { slug: 'auto' }),
}

/** Construction sites share one data-driven interior; finished buildings have their own. */
export function renderInterior(id: LocationId): ReactNode {
  return id in interiors ? interiors[id as BaseLocationId]() : createElement(ConstructionInterior, { siteId: id })
}
