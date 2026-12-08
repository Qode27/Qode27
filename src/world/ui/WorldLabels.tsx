import { useEffect, useRef } from 'react'
import { PiArrowRight, PiHardHat } from 'react-icons/pi'
import { districts, type DistrictId } from '../city'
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
  const districtRefs = useRef(new Map<DistrictId, HTMLSpanElement>())
  const hoveredRef = useRef(hovered)
  useEffect(() => {
    hoveredRef.current = hovered
  }, [hovered])

  useEffect(() => {
    // Label pill sizes, measured lazily and refreshed on resize (never every frame).
    const sizes = new Map<LocationId, { w: number; h: number }>()
    const measure = (id: LocationId, element: HTMLButtonElement) => {
      let size = sizes.get(id)
      if (!size) {
        const pill = element.firstElementChild as HTMLElement | null
        size = { w: pill?.offsetWidth ?? 80, h: pill?.offsetHeight ?? 28 }
        sizes.set(id, size)
      }
      return size
    }
    const onResize = () => sizes.clear()
    window.addEventListener('resize', onResize)

    const unsubscribe = subscribe((frame) => {
      // Declutter: nearest labels claim their space first; a farther label that would overlap one
      // already placed is hidden. The hovered label always shows.
      const placed: { x: number; y: number; w: number; h: number }[] = []
      const ordered = [...frame.labels].sort((a, b) => {
        if (a.id === hoveredRef.current) return -1
        if (b.id === hoveredRef.current) return 1
        return a.depth - b.depth
      })
      ordered.forEach((label) => {
        const element = refs.current.get(label.id)
        if (!element) return
        const { w, h } = measure(label.id, element)
        const box = { x: label.x - w / 2, y: label.y - h - 12, w, h }
        const overlaps = placed.some((other) => box.x < other.x + other.w + 4 && box.x + box.w + 4 > other.x && box.y < other.y + other.h + 2 && box.y + box.h + 2 > other.y)
        const show = label.visible && (!overlaps || label.id === hoveredRef.current)
        if (show) placed.push(box)
        element.style.transform = `translate3d(${Math.round(label.x)}px, ${Math.round(label.y)}px, 0) translate(-50%, -100%)`
        element.style.opacity = show ? '1' : '0'
        element.style.pointerEvents = show ? 'auto' : 'none'
        element.style.zIndex = String(Math.round((1 - label.depth) * 1000) + (label.id === hoveredRef.current ? 2000 : 0))
      })
      // District names show from overview height and give way to any building label they would cover.
      const showDistricts = frame.distance > 110
      frame.districts.forEach((label) => {
        const element = districtRefs.current.get(label.id)
        if (!element) return
        const w = element.offsetWidth
        const h = element.offsetHeight
        const box = { x: label.x - w / 2, y: label.y - h / 2, w, h }
        const overlaps = placed.some((other) => box.x < other.x + other.w && box.x + box.w > other.x && box.y < other.y + other.h && box.y + box.h > other.y)
        element.style.transform = `translate3d(${Math.round(label.x)}px, ${Math.round(label.y)}px, 0) translate(-50%, -50%)`
        element.style.opacity = showDistricts && label.visible && !overlaps ? '1' : '0'
      })
    })
    return () => {
      unsubscribe()
      window.removeEventListener('resize', onResize)
    }
  }, [subscribe])

  return (
    <div className={`pointer-events-none absolute inset-0 transition-opacity duration-300 ${hidden ? 'opacity-0' : 'opacity-100'}`} aria-hidden={hidden}>
      {districts.map((district) => (
        <span
          key={district.id}
          ref={(element) => {
            if (element) districtRefs.current.set(district.id, element)
            else districtRefs.current.delete(district.id)
          }}
          aria-hidden="true"
          className="mono absolute left-0 top-0 whitespace-nowrap rounded-sm px-2 py-0.5 text-xs uppercase tracking-widest text-[#2ec4b0]/90 opacity-0 transition-opacity duration-500 [text-shadow:0_1px_6px_rgba(0,0,0,0.9)]"
        >
          {district.id === 'cbd' ? 'Central business district' : `${district.label} district`}
        </span>
      ))}
      {worldLocations.map((location, index) => {
        const active = hovered === location.id
        const building = location.status === 'construction'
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
            aria-label={`Enter ${location.name}${building ? ', under construction' : ''}. ${location.purpose}`}
            className="absolute left-0 top-0 flex flex-col items-center opacity-0 transition-opacity duration-300 will-change-transform"
          >
            <span
              className={`relative flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold backdrop-blur-md transition-[color,background-color,transform] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] before:absolute before:-inset-2 before:content-[''] active:scale-95 sm:gap-2 sm:rounded-lg sm:px-3 sm:py-2 sm:text-sm ${
                active ? '-translate-y-0.5 bg-[#d6b56a] text-black' : 'bg-black/60 text-white'
              }`}
            >
              {building ? (
                <PiHardHat aria-hidden="true" className={active ? 'text-black/70' : 'text-[#d6b56a]'} />
              ) : (
                <span className={`mono text-xs ${active ? 'text-black/60' : 'text-[#2ec4b0]'}`}>{index + 1}</span>
              )}
              {location.short}
            </span>
            {building ? (
              <span className="mono mt-1 rounded-sm bg-[#d6b56a] px-1 text-xs font-semibold uppercase leading-4 tracking-wide text-black">Under construction</span>
            ) : null}
            {/* Detail card floats above the pill so it never shifts the label's anchor point. */}
            <span
              className={`absolute bottom-full left-1/2 mb-2 w-56 -translate-x-1/2 rounded-xl bg-black/80 p-3 text-left text-xs text-white/80 backdrop-blur-md transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                active ? 'translate-y-0 opacity-100' : 'pointer-events-none translate-y-1 opacity-0'
              }`}
            >
              <span className="block text-sm font-semibold text-white">{location.name}</span>
              {building ? <span className="mt-1 inline-block rounded-sm border border-[#d6b56a] px-1 text-[#d6b56a]">Under construction</span> : null}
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
