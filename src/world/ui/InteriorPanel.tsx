import { useEffect, useRef } from 'react'
import { motion as Motion, useReducedMotion } from 'framer-motion'
import { PiArrowLeft, PiCaretLeft, PiCaretRight } from 'react-icons/pi'
import type { LocationId, WorldLocation } from '../locations'
import { worldLocations } from '../locations'
import { renderInterior } from './interiors/registry'

type InteriorPanelProps = {
  location: WorldLocation
  onClose: () => void
  onNavigate: (id: LocationId) => void
}

const EASE = [0.22, 1, 0.36, 1] as const

/** The inside of a building: slides in over the blurred, frozen world once the camera has arrived. */
export default function InteriorPanel({ location, onClose, onNavigate }: InteriorPanelProps) {
  const reduce = useReducedMotion()
  const headingRef = useRef<HTMLHeadingElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const index = worldLocations.findIndex((item) => item.id === location.id)
  const prev = worldLocations[(index - 1 + worldLocations.length) % worldLocations.length]
  const next = worldLocations[(index + 1) % worldLocations.length]

  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true })
    scrollRef.current?.scrollTo({ top: 0 })
  }, [location.id])

  return (
    <Motion.aside
      key="interior"
      role="dialog"
      aria-modal="false"
      aria-labelledby="interior-title"
      initial={reduce ? { opacity: 0 } : { opacity: 0, x: 48 }}
      animate={{ opacity: 1, x: 0 }}
      exit={reduce ? { opacity: 0 } : { opacity: 0, x: 48 }}
      transition={{ duration: 0.6, ease: EASE }}
      className="absolute inset-y-0 right-0 z-30 flex w-full flex-col bg-[#0b0b0c]/95 backdrop-blur-xl md:w-[min(46rem,62vw)] md:border-l md:border-white/10"
    >
      <header className="shrink-0 border-b border-white/10 px-6 pb-6 pt-24 sm:px-10">
        <nav aria-label="Location" className="flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-2 rounded-lg bg-white/[0.06] px-3 py-2 text-sm font-semibold text-white transition-colors duration-300 hover:bg-white/[0.12] active:scale-[0.98]"
          >
            <PiArrowLeft aria-hidden="true" /> Back to the world
          </button>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onNavigate(prev.id)}
              aria-label={`Previous location: ${prev.name}`}
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-white/70 transition-colors duration-300 hover:bg-white/[0.08] hover:text-white"
            >
              <PiCaretLeft aria-hidden="true" />
            </button>
            <span className="mono text-xs text-white/50">
              {index + 1} / {worldLocations.length}
            </span>
            <button
              type="button"
              onClick={() => onNavigate(next.id)}
              aria-label={`Next location: ${next.name}`}
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-white/70 transition-colors duration-300 hover:bg-white/[0.08] hover:text-white"
            >
              <PiCaretRight aria-hidden="true" />
            </button>
          </div>
        </nav>
        <p className="mono mt-8 text-xs tracking-wide text-[#2ec4b0]">
          World / {location.district} / {location.short}
        </p>
        <h2 id="interior-title" ref={headingRef} tabIndex={-1} className="mt-2 text-3xl font-semibold tracking-tight text-white outline-none sm:text-4xl">
          {location.name}
        </h2>
        <p className="mt-2 text-base text-white/60">{location.purpose}</p>
      </header>

      <div ref={scrollRef} className="flex-1 overflow-y-auto overscroll-contain px-6 py-10 sm:px-10">
        {renderInterior(location.id)}
        <div className="mt-16 flex items-center justify-between border-t border-white/10 pt-6 text-sm">
          <button type="button" onClick={() => onNavigate(prev.id)} className="inline-flex items-center gap-2 text-white/70 transition-colors duration-300 hover:text-white">
            <PiCaretLeft aria-hidden="true" /> {prev.name}
          </button>
          <button type="button" onClick={() => onNavigate(next.id)} className="inline-flex items-center gap-2 text-right text-white/70 transition-colors duration-300 hover:text-white">
            {next.name} <PiCaretRight aria-hidden="true" />
          </button>
        </div>
      </div>
    </Motion.aside>
  )
}
