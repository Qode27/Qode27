import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, useReducedMotion } from 'framer-motion'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import type { WorldEngine, WorldPhase } from '../engine/WorldEngine'
import { getLiveApp } from '../../data/liveApps'
import { isLocationId, locationById, worldLocations, type LocationId } from '../locations'
import { createFrameBus } from './frameBus'
import InteriorPanel from './InteriorPanel'
import LoadingOverlay from './LoadingOverlay'
import MapFallback from './MapFallback'
import WorldHud from './WorldHud'
import WorldLabels from './WorldLabels'

const VISITED_KEY = 'qode27.world.visited'
const HINT_KEY = 'qode27.world.hint-dismissed'

function supportsWebGL() {
  try {
    const canvas = document.createElement('canvas')
    return Boolean(window.WebGLRenderingContext && (canvas.getContext('webgl2') || canvas.getContext('webgl')))
  } catch {
    return false
  }
}

function pickQuality(): 'high' | 'low' {
  const nav = navigator as Navigator & { deviceMemory?: number }
  const small = window.matchMedia('(max-width: 767px)').matches
  return small || (nav.hardwareConcurrency ?? 8) <= 4 || (nav.deviceMemory ?? 8) <= 4 ? 'low' : 'high'
}

const readStorage = (key: string) => {
  try {
    return window.localStorage.getItem(key)
  } catch {
    return null
  }
}
const writeStorage = (key: string, value: string) => {
  try {
    window.localStorage.setItem(key, value)
  } catch {
    /* storage unavailable: preferences simply are not remembered */
  }
}

/**
 * The explorable world. The URL's `at` parameter is the single source of truth for which
 * building is open, so deep links, the back button, the dock, and in-world clicks all agree.
 */
export default function WorldExperience() {
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const routerLocation = useLocation()
  const rawAt = params.get('at')
  const at: LocationId | null = isLocationId(rawAt) ? rawAt : null

  const reduceMotion = useReducedMotion() ?? false
  const webgl = useMemo(supportsWebGL, [])
  const quality = useMemo(pickQuality, [])
  const [mode, setMode] = useState<'3d' | 'map'>(webgl ? '3d' : 'map')
  const [progress, setProgress] = useState(0)
  const [phase, setPhase] = useState<WorldPhase>('loading')
  const [engineCurrent, setEngineCurrent] = useState<LocationId | null>(null)
  const [hovered, setHovered] = useState<LocationId | null>(null)
  const [visited, setVisited] = useState<Set<LocationId>>(() => {
    const stored = readStorage(VISITED_KEY)
    return new Set((stored ? (JSON.parse(stored) as string[]) : []).filter(isLocationId))
  })
  const [hint, setHint] = useState(() => readStorage(HINT_KEY) !== '1')

  const containerRef = useRef<HTMLDivElement>(null)
  const engineRef = useRef<WorldEngine | null>(null)
  const engineTarget = useRef<LocationId | null>(null)
  const lastSelect = useRef(0)
  const [previous, setPrevious] = useState<LocationId | null>(null)
  const bus = useMemo(createFrameBus, [])

  /** Warm the image cache for a building's interior before the visitor arrives. */
  const preload = useCallback((id: LocationId | null) => {
    const app = id ? getLiveApp(id) : undefined
    if (app) new Image().src = app.screenshot
  }, [])

  // ---------- URL-driven navigation ----------

  const enterLocation = useCallback(
    (id: LocationId) => {
      if (id === at) return
      // Ignore a second selection within a moment of the first (double clicks, quick double taps).
      const now = performance.now()
      if (now - lastSelect.current < 350) return
      lastSelect.current = now
      preload(id)
      // Opening from the world pushes a history entry; moving between buildings replaces it.
      // Keep the existing history state when replacing, so a deep-linked visit never "goes back" off the site.
      setParams({ at: id }, at ? { replace: true, state: routerLocation.state } : { state: { world: true } })
    },
    [at, setParams, routerLocation.state, preload],
  )
  const enterRef = useRef(enterLocation)
  useEffect(() => {
    enterRef.current = enterLocation
  }, [enterLocation])

  const closeInterior = useCallback(() => {
    if ((routerLocation.state as { world?: boolean } | null)?.world) navigate(-1)
    else setParams({}, { replace: true })
  }, [navigate, routerLocation.state, setParams])

  const goOverview = useCallback(() => {
    engineTarget.current = null
    if (at) setParams({}, { replace: true })
    void engineRef.current?.overview()
  }, [at, setParams])

  // ---------- Engine lifecycle ----------

  useEffect(() => {
    if (mode !== '3d') return
    const container = containerRef.current
    if (!container) return
    let cancelled = false
    let engine: WorldEngine | null = null
    setProgress(0)
    setPhase('loading')

    import('../engine/WorldEngine')
      .then(({ WorldEngine: Engine }) => {
        if (cancelled) return
        engine = new Engine(
          container,
          worldLocations,
          { quality, reducedMotion: reduceMotion },
          {
            onProgress: setProgress,
            onPhase: (next, id) => {
              setPhase(next)
              setEngineCurrent(id)
            },
            onHover: setHovered,
            onSelect: (id) => enterRef.current(id),
            onFrame: bus.emit,
            onError: () => setMode('map'),
          },
        )
        engineRef.current = engine
        if (import.meta.env.DEV) (window as unknown as { __qode27World?: WorldEngine }).__qode27World = engine
        return engine.init()
      })
      .catch(() => {
        if (!cancelled) setMode('map')
      })

    return () => {
      cancelled = true
      engine?.dispose()
      engineRef.current = null
      engineTarget.current = null
    }
  }, [mode, quality, reduceMotion, bus])

  const ready = mode === 'map' || phase !== 'loading'

  // Keep the engine in step with the URL.
  useEffect(() => {
    const engine = engineRef.current
    if (mode !== '3d' || !engine || !ready) return
    if (at && engineTarget.current !== at) {
      engineTarget.current = at
      void engine.enter(at)
    } else if (!at && engineTarget.current) {
      engineTarget.current = null
      void engine.exit()
    }
  }, [at, mode, ready])

  // The interior starts sliding in as the camera begins its final approach, not after it lands.
  const interiorOpen = Boolean(at) && (mode === 'map' || ((phase === 'entering' || phase === 'inside') && engineCurrent === at))

  // Remember the last building visited, for the "back to" shortcut.
  useEffect(() => {
    if (interiorOpen && at) return () => setPrevious(at)
  }, [interiorOpen, at])

  // Stop the page from rubber-banding or pull-to-refresh while exploring on touch screens.
  useEffect(() => {
    const html = document.documentElement
    const previousValue = html.style.overscrollBehavior
    html.style.overscrollBehavior = 'none'
    document.body.style.overscrollBehavior = 'none'
    return () => {
      html.style.overscrollBehavior = previousValue
      document.body.style.overscrollBehavior = ''
    }
  }, [])

  // Remember which buildings have been visited.
  useEffect(() => {
    if (!interiorOpen || !at || visited.has(at)) return
    const next = new Set(visited).add(at)
    setVisited(next)
    writeStorage(VISITED_KEY, JSON.stringify([...next]))
  }, [interiorOpen, at, visited])

  // Keyboard: Escape steps back out, number keys travel.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      if (target && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))) return
      if (event.key === 'Escape') {
        if (at) closeInterior()
        else if (phase !== 'overview') goOverview()
        return
      }
      if (event.key === '+' || event.key === '=') return engineRef.current?.zoom(1)
      if (event.key === '-' || event.key === '_') return engineRef.current?.zoom(-1)
      if (event.key === 'q' || event.key === 'Q' || event.key === '[') return engineRef.current?.rotate(-1)
      if (event.key === 'e' || event.key === 'E' || event.key === ']') return engineRef.current?.rotate(1)
      const index = event.key === '0' ? 9 : Number(event.key) - 1
      if (!event.metaKey && !event.ctrlKey && !event.altKey && index >= 0 && index < worldLocations.length) enterLocation(worldLocations[index].id)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [at, phase, closeInterior, goOverview, enterLocation])

  const onHover = useCallback(
    (id: LocationId | null) => {
      setHovered(id)
      engineRef.current?.setHovered(id)
      preload(id)
    },
    [preload],
  )

  const dismissHint = () => {
    setHint(false)
    writeStorage(HINT_KEY, '1')
  }

  const current = at ?? engineCurrent
  const openLocation = at ? locationById(at) : undefined
  const dimmed = mode === '3d' && (phase === 'entering' || phase === 'inside')
  const frozen = mode === '3d' && phase === 'inside'

  return (
    <div className="relative h-[100dvh] w-full overflow-hidden bg-[#050506] text-white">
      {mode === '3d' ? (
        <div
          ref={containerRef}
          className={`absolute inset-0 transition-[filter,transform] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] ${frozen ? 'scale-[1.02] blur-[6px]' : ''}`}
        />
      ) : (
        <MapFallback current={current} hovered={hovered} onHover={onHover} onSelect={enterLocation} />
      )}

      {/* Dimming is a cheap overlay while the camera still moves; blur waits until the frame is frozen. */}
      <div aria-hidden="true" className={`pointer-events-none absolute inset-0 bg-black transition-opacity duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] ${dimmed ? 'opacity-50' : 'opacity-0'}`} />

      {mode === '3d' ? (
        <WorldLabels subscribe={bus.subscribe} hovered={hovered} hidden={!ready || phase === 'flying' || dimmed || phase === 'exiting'} onHover={onHover} onSelect={enterLocation} />
      ) : null}

      <WorldHud
        mode={mode}
        phase={mode === 'map' ? (at ? 'inside' : 'overview') : phase}
        current={current}
        previous={previous && previous !== current ? previous : null}
        visited={visited}
        hint={hint && ready}
        subscribe={mode === '3d' ? bus.subscribe : undefined}
        canToggleMode={webgl}
        onEnter={enterLocation}
        onHover={onHover}
        onOverview={goOverview}
        onZoom={(direction) => engineRef.current?.zoom(direction)}
        onRotate={(direction) => engineRef.current?.rotate(direction)}
        onToggleMode={() => setMode((value) => (value === '3d' ? 'map' : '3d'))}
        onDismissHint={dismissHint}
      />

      <AnimatePresence>
        {interiorOpen && openLocation ? <InteriorPanel key="interior" location={openLocation} onClose={closeInterior} onNavigate={enterLocation} /> : null}
      </AnimatePresence>

      {mode === '3d' ? <LoadingOverlay progress={progress} visible={!ready} /> : null}

      <p className="sr-only" aria-live="polite">
        {openLocation && interiorOpen ? `Inside ${openLocation.name}` : current && phase === 'flying' ? `Travelling to ${locationById(current)?.name}` : ''}
      </p>
    </div>
  )
}
