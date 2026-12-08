import { useEffect, useRef } from 'react'
import type { LocationId } from '../locations'
import { mapViewBox, worldLocations } from '../locations'
import CityGround from './CityGround'
import type { Subscribe } from './frameBus'

type MinimapProps = {
  subscribe?: Subscribe
  current: LocationId | null
  visited: Set<LocationId>
  onSelect: (id: LocationId) => void
  className?: string
}

const viewBox = mapViewBox(2)

/** Top-down map of the city. Dots travel to buildings; the wedge shows where the camera is looking. */
export default function Minimap({ subscribe, current, visited, onSelect, className = '' }: MinimapProps) {
  const markerRef = useRef<SVGGElement>(null)

  useEffect(() => {
    if (!subscribe) return
    return subscribe((frame) => {
      const marker = markerRef.current
      if (!marker) return
      const angle = (Math.atan2(-Math.cos(frame.azimuth), -Math.sin(frame.azimuth)) * 180) / Math.PI
      const spread = Math.max(0.5, Math.min(1.6, frame.distance / 90))
      marker.setAttribute('transform', `translate(${frame.target.x.toFixed(2)} ${frame.target.z.toFixed(2)}) rotate(${angle.toFixed(1)}) scale(${spread.toFixed(2)})`)
    })
  }, [subscribe])

  return (
    <svg viewBox={viewBox} className={className} role="group" aria-label="Minimap of the Qode27 world">
      <CityGround />
      {subscribe ? (
        <g ref={markerRef} aria-hidden="true">
          <path d="M0 0 L10 -5 L10 5 Z" fill="#2ec4b0" fillOpacity="0.25" />
          <circle r="1.4" fill="#2ec4b0" />
        </g>
      ) : null}
      {worldLocations.map((location) => {
        const active = current === location.id
        return (
          <g
            key={location.id}
            role="button"
            tabIndex={0}
            aria-label={`Go to ${location.name}`}
            className="cursor-pointer outline-none [&:focus-visible>circle:first-child]:stroke-white"
            onClick={() => onSelect(location.id)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault()
                onSelect(location.id)
              }
            }}
          >
            <circle cx={location.position[0]} cy={location.position[1]} r={active ? 5 : 4} fill={active ? '#d6b56a' : '#1f1f23'} stroke={visited.has(location.id) ? '#2ec4b0' : '#c9a14a'} strokeWidth="0.8" strokeDasharray={location.status === 'construction' ? '1.6 1.2' : undefined} />
            <circle cx={location.position[0]} cy={location.position[1]} r="8" fill="transparent" />
          </g>
        )
      })}
    </svg>
  )
}
