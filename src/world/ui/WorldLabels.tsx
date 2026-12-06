import { useEffect, useRef } from 'react'
import { PiArrowRight } from 'react-icons/pi'
import type { LocationId } from '../locations'
import { worldLocations } from '../locations'
import type { Subscribe } from './frameBus'

type WorldLabelsProps = {
  subscribe: Subscribe
  hovered: LocationId | null
  hidden: boolean
  onHover: (id: LocationId | null) => void
  onSelect: (id: LocationId) => void
}

/**
 * HTML labels pinned above each building. They are real buttons, so every building can be
 * reached and entered with the keyboard or a screen reader, not only by clicking the canvas.
 */
export default function WorldLabels({ subscribe, hovered, hidden, onHover, onSelect }: WorldLabelsProps) {
  const refs = useRef(new Map<LocationId, HTMLButtonElement>())

  useEffect(
    () =>
      subscribe((frame) => {
        frame.labels.forEach((label) => {
          const element = refs.current.get(label.id)
          if (!element) return
          element.style.transform = `translate3d(${Math.round(label.x)}px, ${Math.round(label.y)}px, 0) translate(-50%, -100%)`
          element.style.opacity = label.visible ? '1' : '0'
          element.style.pointerEvents = label.visible ? 'auto' : 'none'
          element.style.zIndex = String(Math.round((1 - label.depth) * 1000))
        })
      }),
    [subscribe],
  )

  return (
    <div className={`pointer-events-none absolute inset-0 transition-opacity duration-300 ${hidden ? 'opacity-0' : 'opacity-100'}`} aria-hidden={hidden}>
      {worldLocations.map((location, index) => {
        const active = hovered === location.id
        return (
          <button
            key={location.id}
            ref={(element) => {
              if (element) refs.current.set(location.id, element)
              else refs.current.delete(location.id)
            }}
            type="button"
            tabIndex={hidden ? -1 : 0}
            onClick={() => onSelect(location.id)}
            onMouseEnter={() => onHover(location.id)}
            onMouseLeave={() => onHover(null)}
            onFocus={() => onHover(location.id)}
            onBlur={() => onHover(null)}
            aria-label={`Enter ${location.name}. ${location.purpose}`}
            className="absolute left-0 top-0 flex flex-col items-center opacity-0 transition-opacity duration-300 will-change-transform"
          >
            <span
              className={`flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold backdrop-blur-md sm:gap-2 sm:rounded-lg sm:px-3 sm:py-2 sm:text-sm transition-colors duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                active ? 'bg-[#d6b56a] text-black' : 'bg-black/60 text-white'
              }`}
            >
              <span className={`mono text-xs ${active ? 'text-black/60' : 'text-[#2ec4b0]'}`}>{index + 1}</span>
              {location.short}
            </span>
            {/* Detail card floats above the pill so it never shifts the label's anchor point. */}
            <span
              className={`absolute bottom-full left-1/2 mb-2 w-56 -translate-x-1/2 rounded-xl bg-black/80 p-3 text-left text-xs text-white/80 backdrop-blur-md transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                active ? 'translate-y-0 opacity-100' : 'pointer-events-none translate-y-1 opacity-0'
              }`}
            >
              <span className="block text-sm font-semibold text-white">{location.name}</span>
              <span className="mt-1 block">{location.purpose}</span>
              <span className="mt-2 inline-flex items-center gap-1 font-semibold text-[#d6b56a]">
                Enter <PiArrowRight aria-hidden="true" />
              </span>
            </span>
            <span aria-hidden="true" className="mt-1 h-2 w-px bg-white/40 sm:h-4" />
          </button>
        )
      })}
    </div>
  )
}
