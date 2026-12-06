import { createElement, type ReactNode } from 'react'
import type { LocationId } from '../../locations'
import ArcadeInterior from './ArcadeInterior'
import CommsInterior from './CommsInterior'
import HqInterior from './HqInterior'
import LabsInterior from './LabsInterior'
import ProductInterior from './ProductInterior'
import ShowcaseInterior from './ShowcaseInterior'
import SolutionInterior from './SolutionInterior'

/** Which interior each building opens into. */
export const interiors: Record<LocationId, () => ReactNode> = {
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
