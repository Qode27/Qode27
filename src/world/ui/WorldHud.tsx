import { Link } from 'react-router-dom'
import { PiArrowBendUpLeft, PiArrowClockwise, PiArrowCounterClockwise, PiCheck, PiCompass, PiCube, PiHardHat, PiMapTrifold, PiMinus, PiPlus, PiX } from 'react-icons/pi'
import type { WorldPhase } from '../engine/WorldEngine'
import type { LocationId } from '../locations'
import { locationById, worldLocations } from '../locations'
import Minimap from './Minimap'
import type { Subscribe } from './frameBus'

type WorldHudProps = {
  mode: '3d' | 'map'
  phase: WorldPhase
  current: LocationId | null
  /** The last building visited, offered as a one-tap way back. */
  previous: LocationId | null
  visited: Set<LocationId>
  hint: boolean
  subscribe?: Subscribe
  canToggleMode: boolean
  onEnter: (id: LocationId) => void
  onHover: (id: LocationId | null) => void
  onOverview: () => void
  onZoom: (direction: 1 | -1) => void
  onRotate: (direction: 1 | -1) => void
  onToggleMode: () => void
  onDismissHint: () => void
}

const control =
  'inline-flex h-11 w-11 items-center justify-center rounded-lg bg-black/70 lg:h-10 lg:w-10 text-white backdrop-blur-md transition-colors duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[#272727] active:scale-[0.98] disabled:opacity-40'

/** Everything layered over the world: where you are, how to move, and where you can go. */
export default function WorldHud(props: WorldHudProps) {
  const { mode, phase, current, previous, visited, hint, subscribe, canToggleMode, onEnter, onHover, onOverview, onZoom, onRotate, onToggleMode, onDismissHint } = props
  const location = locationById(current)
  const back = locationById(previous)
  const inside = phase === 'inside' || phase === 'entering'
  const travelling = phase === 'flying' && Boolean(location)
  const atOverview = !current && (phase === 'overview' || phase === 'loading' || mode === 'map')

  return (
    <>
      {/* Location indicator */}
      <div className={`pointer-events-none absolute left-4 top-20 z-20 max-w-[16rem] transition-opacity duration-300 sm:left-6 sm:top-24 lg:max-w-sm ${inside ? 'opacity-0' : 'opacity-100'}`}>
        <div className="pointer-events-auto rounded-2xl bg-black/70 p-4 backdrop-blur-md lg:p-6">
          <p className="mono text-xs tracking-wide text-[#2ec4b0]" aria-live="polite">
            {travelling ? (
              <span className="inline-flex items-center gap-2">
                <span aria-hidden="true" className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#2ec4b0]" /> Travelling to
              </span>
            ) : location ? (
              `${location.district}${location.status === 'construction' ? ' · Under construction' : ''}`
            ) : (
              'World overview'
            )}
          </p>
          <h1 className="mt-1 text-lg font-semibold tracking-tight text-white lg:text-2xl">{location ? location.name : 'Explore the Qode27 world'}</h1>
          <p className="mt-1 hidden text-sm text-white/60 lg:block">
            {location ? location.purpose : 'Every building is part of what we do. Select one to step inside.'}
          </p>
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 empty:hidden">
            {!atOverview && !inside ? (
              <button type="button" onClick={onOverview} className="inline-flex min-h-8 items-center gap-2 text-sm font-semibold text-[#d6b56a] transition-colors duration-300 hover:text-white">
                <PiCompass aria-hidden="true" /> World overview
              </button>
            ) : null}
            {back && !inside && !travelling ? (
              <button
                type="button"
                onClick={() => onEnter(back.id)}
                className="inline-flex min-h-8 items-center gap-2 text-sm font-semibold text-white/70 transition-colors duration-300 hover:text-white"
              >
                <PiArrowBendUpLeft aria-hidden="true" /> Back to {back.short}
              </button>
            ) : null}
          </div>
        </div>
      </div>

      {/* First-visit hint */}
      {hint && !inside ? (
        <div role="note" className="absolute bottom-40 left-1/2 z-20 flex w-max max-w-[90vw] -translate-x-1/2 items-center gap-3 rounded-xl bg-black/75 px-4 py-3 text-sm text-white/80 backdrop-blur-md md:bottom-24 md:gap-4">
          {mode === '3d' ? (
            <span className="md:hidden">
              <strong className="font-semibold text-white">Drag</strong> to move · <strong className="font-semibold text-white">pinch</strong> to zoom · <strong className="font-semibold text-white">two-finger drag</strong> to rotate ·{' '}
              <strong className="font-semibold text-white">tap</strong> a building
            </span>
          ) : null}
          {mode === '3d' ? (
            <span className="hidden md:inline">
              <strong className="font-semibold text-white">Drag</strong> to move · <strong className="font-semibold text-white">scroll</strong> to zoom ·{' '}
              <strong className="font-semibold text-white">right drag</strong> or <strong className="font-semibold text-white">Q / E</strong> to rotate · <strong className="font-semibold text-white">click</strong> a building to
              enter
            </span>
          ) : (
            <span>Select a building on the map to step inside.</span>
          )}
          <button type="button" onClick={onDismissHint} aria-label="Dismiss hint" className="-m-2 rounded-md p-2 text-white/60 transition-colors duration-300 hover:text-white">
            <PiX aria-hidden="true" />
          </button>
        </div>
      ) : null}

      {/* Dock: travel between locations */}
      <nav
        aria-label="World locations"
        className={`absolute inset-x-0 bottom-0 z-20 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] transition-opacity duration-300 sm:bottom-4 sm:px-0 ${inside ? 'pointer-events-none opacity-0' : 'opacity-100'}`}
      >
        <ul className="mx-auto flex w-full max-w-max gap-1 overflow-x-auto rounded-2xl bg-black/75 p-2 backdrop-blur-md [scrollbar-width:none]">
          <li>
            <button
              type="button"
              onClick={onOverview}
              aria-current={atOverview ? 'location' : undefined}
              className={`inline-flex h-11 items-center gap-2 whitespace-nowrap rounded-lg px-3 active:scale-[0.97] lg:h-10 text-sm font-semibold transition-colors duration-300 ${
                atOverview ? 'bg-[#d6b56a] text-black' : 'text-white/80 hover:bg-white/[0.08] hover:text-white'
              }`}
            >
              <PiCompass aria-hidden="true" /> World
            </button>
          </li>
          {worldLocations.map((item, index) => {
            const active = current === item.id
            return (
              <li key={item.id}>
                <a
                  href={`/?at=${item.id}`}
                  onClick={(event) => {
                    event.preventDefault()
                    onEnter(item.id)
                  }}
                  onMouseEnter={() => onHover(item.id)}
                  onMouseLeave={() => onHover(null)}
                  aria-current={active ? 'location' : undefined}
                  title={`${index + 1}. ${item.name}${item.status === 'construction' ? ' (under construction)' : ''}`}
                  className={`inline-flex h-11 items-center gap-2 whitespace-nowrap rounded-lg px-3 active:scale-[0.97] lg:h-10 text-sm font-medium transition-colors duration-300 ${
                    active ? 'bg-white text-black' : 'text-white/80 hover:bg-white/[0.08] hover:text-white'
                  }`}
                >
                  {item.status === 'construction' ? (
                    <PiHardHat aria-label="under construction" className={active ? 'text-black/60' : 'text-[#d6b56a]'} />
                  ) : visited.has(item.id) ? (
                    <PiCheck aria-label="visited" className={active ? 'text-black/60' : 'text-[#2ec4b0]'} />
                  ) : (
                    <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-[#d6b56a]" />
                  )}
                  {item.short}
                </a>
              </li>
            )
          })}
        </ul>
      </nav>

      {/* Camera tools and minimap */}
      <div className={`absolute bottom-24 right-3 z-20 flex flex-col items-end gap-2 transition-opacity duration-300 sm:right-6 lg:bottom-6 ${inside ? 'pointer-events-none opacity-0' : 'opacity-100'}`}>
        <div className="hidden rounded-2xl bg-black/70 p-2 backdrop-blur-md lg:block">
          <Minimap subscribe={subscribe} current={current} visited={visited} onSelect={onEnter} className="h-40 w-40" />
        </div>
        <div className="flex gap-2 lg:flex-col">
          {mode === '3d' ? (
            <>
              <button type="button" className={control} onClick={() => onZoom(1)} aria-label="Zoom in">
                <PiPlus aria-hidden="true" />
              </button>
              <button type="button" className={control} onClick={() => onZoom(-1)} aria-label="Zoom out">
                <PiMinus aria-hidden="true" />
              </button>
              <button type="button" className={control} onClick={() => onRotate(-1)} aria-label="Rotate view left" title="Rotate left (Q)">
                <PiArrowCounterClockwise aria-hidden="true" />
              </button>
              <button type="button" className={control} onClick={() => onRotate(1)} aria-label="Rotate view right" title="Rotate right (E)">
                <PiArrowClockwise aria-hidden="true" />
              </button>
            </>
          ) : null}
          {canToggleMode ? (
            <button type="button" className={control} onClick={onToggleMode} aria-label={mode === '3d' ? 'Switch to 2D map' : 'Switch to 3D world'} title={mode === '3d' ? '2D map' : '3D world'}>
              {mode === '3d' ? <PiMapTrifold aria-hidden="true" /> : <PiCube aria-hidden="true" />}
            </button>
          ) : null}
        </div>
      </div>

      <Link
        to="/overview"
        className={`absolute bottom-6 left-6 z-20 hidden rounded-lg bg-black/70 px-3 py-2 text-sm font-medium text-white/70 backdrop-blur-md transition-colors duration-300 hover:text-white xl:inline-flex ${inside ? 'pointer-events-none opacity-0' : ''}`}
      >
        Prefer reading? Classic overview
      </Link>
    </>
  )
}
