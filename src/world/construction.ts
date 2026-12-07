/**
 * Construction sites: verticals Qode27 is planning, shown in the world as buildings under
 * construction. Add or enable a site here; no scene code needs to change.
 *
 * Rules for this file:
 * - Planned applications are concepts, not launched products. The UI labels them as planned.
 * - Leave `progress` and `estimatedLaunch` unset unless there is a real, approved figure or date.
 * - Positions share the islands with finished buildings. In development, an enabled site that
 *   overlaps a building, crosses a walkway, or hangs off its island logs a warning.
 */
import type { IslandId } from './locations'

export type ConstructionSiteId = 'education' | 'finance' | 'logistics' | 'ai-lab'

/** Proportions of the half-built structure. Each model reads differently from a distance. */
export type ConstructionModel = 'campus' | 'tower' | 'depot' | 'lab'

export type ConstructionStatus = 'under-construction' | 'planned'

export type PlannedApplication = { name: string; description: string }

export type ConstructionSite = {
  id: ConstructionSiteId
  /** Only enabled sites appear in the world, the dock, the maps, and deep links. */
  enabled: boolean
  name: string
  short: string
  district: string
  description: string
  applications: PlannedApplication[]
  status: ConstructionStatus
  model: ConstructionModel
  position: [number, number]
  island: IslandId
  rotation: number
  viewAzimuth: number
  radius: number
  /** Optional 0 to 100. Leave unset unless the figure is real. */
  progress?: number
  /** Optional free text such as "Planned for 2027". Leave unset unless approved. */
  estimatedLaunch?: string
}

export const constructionStatusLabel: Record<ConstructionStatus, string> = {
  'under-construction': 'Under construction',
  planned: 'Planned',
}

export const constructionSites: ConstructionSite[] = [
  {
    id: 'education',
    enabled: true,
    name: 'Qode27 Education',
    short: 'Education',
    district: 'Education district',
    description: 'Building digital learning experiences and technology solutions for the education ecosystem.',
    applications: [
      { name: 'Learning Management System (LMS)', description: 'Course management, lessons and learning activities.' },
      { name: 'Online Examination Platform', description: 'Digital assessments and examination workflows.' },
      { name: 'Student Management System', description: 'Student records, academic administration and progress.' },
      { name: 'Learning Analytics', description: 'Learning progress and performance insights.' },
    ],
    status: 'under-construction',
    model: 'campus',
    position: [-12, 26],
    island: 'main',
    rotation: 20,
    viewAzimuth: -10,
    radius: 5.5,
  },
  // Prepared but not shown. Fill in the description and planned applications before enabling.
  {
    id: 'finance',
    enabled: false,
    name: 'Qode27 Finance',
    short: 'Finance',
    district: 'Finance district',
    description: '',
    applications: [],
    status: 'under-construction',
    model: 'tower',
    position: [-29, -1],
    island: 'main',
    rotation: 90,
    viewAzimuth: -80,
    radius: 5,
  },
  {
    id: 'logistics',
    enabled: false,
    name: 'Qode27 Logistics',
    short: 'Logistics',
    district: 'Logistics district',
    description: '',
    applications: [],
    status: 'under-construction',
    model: 'depot',
    position: [-12, -25],
    island: 'main',
    rotation: -20,
    viewAzimuth: -30,
    radius: 5,
  },
  {
    id: 'ai-lab',
    enabled: false,
    name: 'AI Innovation Lab',
    short: 'AI Lab',
    district: 'Innovation quarter',
    description: '',
    applications: [],
    status: 'under-construction',
    model: 'lab',
    // No free plot is left on the current islands; pick a position (or add an islet) before enabling.
    position: [25, -22],
    island: 'main',
    rotation: 0,
    viewAzimuth: 40,
    radius: 5,
  },
]

export const enabledConstructionSites = constructionSites.filter((site) => site.enabled)

export const getConstructionSite = (id: string | null | undefined) => constructionSites.find((site) => site.id === id)
