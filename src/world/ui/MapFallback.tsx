import type { ReactNode } from 'react'
import type { BuildingKind, LocationId } from '../locations'
import { bridge, islands, mapViewBox, worldLocations, worldPaths } from '../locations'

type MapFallbackProps = {
  current: LocationId | null
  hovered: LocationId | null
  onHover: (id: LocationId | null) => void
  onSelect: (id: LocationId) => void
}

const GOLD = '#c9a14a'
const TEAL = '#2ec4b0'
const BODY = '#2b2b30'

/** Simple top-down glyphs that echo each building's 3D silhouette. */
const glyphs: Record<BuildingKind, ReactNode> = {
  hq: (
    <>
      <rect x="-4" y="-4" width="8" height="8" fill={BODY} />
      <rect x="-2.6" y="-2.6" width="5.2" height="5.2" fill="#3a3a40" />
      <circle r="1.4" fill="none" stroke={GOLD} strokeWidth="0.5" />
    </>
  ),
  hospital: (
    <>
      <rect x="-6" y="-3.5" width="12" height="7" fill={BODY} />
      <rect x="-0.6" y="-2" width="1.2" height="4" fill={TEAL} />
      <rect x="-2" y="-0.6" width="4" height="1.2" fill={TEAL} />
    </>
  ),
  campus: (
    <>
      <rect x="-6" y="-4.5" width="4.5" height="9" fill={BODY} />
      <rect x="1.5" y="-4.5" width="4.5" height="9" fill={BODY} />
      <rect x="-1.5" y="-1" width="3" height="2" fill={GOLD} />
    </>
  ),
  arcade: (
    <>
      <rect x="-8" y="-3.5" width="16" height="7" fill={BODY} />
      {[-6, -2, 2, 6].map((x) => (
        <rect key={x} x={x - 0.6} y="-0.6" width="1.2" height="1.2" fill={TEAL} />
      ))}
    </>
  ),
  labs: (
    <>
      <circle r="5" fill={BODY} />
      <circle r="3.2" fill="none" stroke={TEAL} strokeWidth="0.5" />
      <circle r="1.2" fill={TEAL} />
    </>
  ),
  gallery: (
    <>
      <rect x="-5" y="-3" width="10" height="4.4" fill={BODY} />
      {[-3.6, 0, 3.6].map((x) => (
        <rect key={x} x={x - 1.1} y="2.2" width="2.2" height="0.8" fill={GOLD} />
      ))}
    </>
  ),
  comms: (
    <>
      <circle r="4" fill={BODY} />
      <circle r="1" fill={GOLD} />
      <circle r="2.6" fill="none" stroke={TEAL} strokeWidth="0.4" />
    </>
  ),
  showroom: (
    <>
      <rect x="-6" y="-4.5" width="12" height="6" fill={BODY} />
      <circle cy="2.8" r="2.6" fill="none" stroke={GOLD} strokeWidth="0.5" />
      <rect x="-1.5" y="2.1" width="3" height="1.4" rx="0.4" fill={GOLD} />
    </>
  ),
  pharmacy: (
    <>
      <rect x="-4" y="-3.8" width="8" height="6.4" fill={BODY} />
      <rect x="-0.5" y="-2.2" width="1" height="3.2" fill={TEAL} />
      <rect x="-1.6" y="-1.1" width="3.2" height="1" fill={TEAL} />
    </>
  ),
  construction: (
    <>
      <rect x="-4.5" y="-3.5" width="9" height="7" fill="none" stroke={GOLD} strokeWidth="0.4" strokeDasharray="1 0.8" />
      <rect x="-3" y="-2.3" width="6" height="4" fill={BODY} />
      <line x1="-4" y1="-3" x2="3.5" y2="-3" stroke={GOLD} strokeWidth="0.5" />
      <circle cx="-4" cy="-3" r="0.7" fill={GOLD} />
    </>
  ),
  warehouse: (
    <>
      <rect x="-6.1" y="-4.7" width="11" height="7" fill={BODY} />
      {[-4.1, -1.35, 1.4, 4.15].map((x) => (
        <rect key={x} x={x - 0.1} y="-4.7" width="0.25" height="7" fill={TEAL} />
      ))}
      <rect x="4.9" y="-1.2" width="2.2" height="3.4" fill={GOLD} />
    </>
  ),
}

const viewBox = mapViewBox()
const paths = worldPaths()

/** The same world as a flat map, for devices without WebGL or visitors who prefer it. */
export default function MapFallback({ current, hovered, onHover, onSelect }: MapFallbackProps) {
  return (
    <div className="absolute inset-0 flex items-center justify-center bg-[#050506] px-4 pb-24 pt-40 sm:pb-24 sm:pt-28">
      <svg viewBox={viewBox} className="h-full max-h-[80vh] w-full max-w-4xl" role="group" aria-label="Map of the Qode27 world">
        {islands.map((island) => (
          <circle key={island.id} cx={island.center[0]} cy={island.center[1]} r={island.radius} fill="#18181b" stroke={GOLD} strokeOpacity="0.7" strokeWidth="0.4" />
        ))}
        <line x1={bridge.from[0]} y1={bridge.from[1]} x2={bridge.to[0]} y2={bridge.to[1]} stroke={GOLD} strokeOpacity="0.8" strokeWidth="2.6" />
        {paths.map(({ from, to }, index) => (
          <line key={index} x1={from[0]} y1={from[1]} x2={to[0]} y2={to[1]} stroke="#2a2a2f" strokeWidth="1.8" />
        ))}
        <text x={islands[1].center[0]} y={islands[1].center[1] - islands[1].radius - 1.2} textAnchor="middle" fontSize="2.4" fill="#2ec4b0" fontFamily="Geist Mono, monospace">
          Solutions district
        </text>
        {worldLocations.map((location) => {
          const active = hovered === location.id || current === location.id
          const [x, z] = location.position
          return (
            <g
              key={location.id}
              role="button"
              tabIndex={0}
              aria-label={`Enter ${location.name}. ${location.purpose}`}
              transform={`translate(${x} ${z})`}
              className="cursor-pointer outline-none"
              onClick={() => onSelect(location.id)}
              onMouseEnter={() => onHover(location.id)}
              onMouseLeave={() => onHover(null)}
              onFocus={() => onHover(location.id)}
              onBlur={() => onHover(null)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault()
                  onSelect(location.id)
                }
              }}
            >
              <circle r={location.radius + 1.4} fill="#1f1f23" stroke={active || location.status === 'construction' ? GOLD : 'transparent'} strokeWidth="0.5" strokeDasharray={location.status === 'construction' && !active ? '1.4 1' : undefined} />
              <g transform={`rotate(${-location.rotation})`}>{glyphs[location.kind]}</g>
              <text y={location.radius + 4.2} textAnchor="middle" fontSize="2.6" fontWeight="600" fill={active ? '#ffffff' : '#a3a3a3'} fontFamily="Geist, sans-serif">
                {location.short}
              </text>
            </g>
          )
        })}
      </svg>
    </div>
  )
}
