import * as THREE from 'three'
import { MapControls } from 'three/examples/jsm/controls/MapControls.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { islands, validateConstructionPlacement, type LocationId, type WorldLocation } from '../locations'
import { createBuilding, type BuildingHandle } from './buildings'
import { applyPose, easeInOutCubic, easeOutQuint, lerpPose, poseFromCamera, type CameraPose } from './cameraRig'
import { createEnvironment, ISLAND_RADIUS, type Environment } from './environment'
import { createSharedMaterials, palette, type SharedMaterials } from './materials'

export type WorldPhase = 'loading' | 'overview' | 'flying' | 'focused' | 'entering' | 'inside' | 'exiting'

export type LabelFrame = { id: LocationId; x: number; y: number; visible: boolean; depth: number }

export type FrameInfo = {
  labels: LabelFrame[]
  /** Camera target on the ground plane, and the direction the camera looks from. */
  target: { x: number; z: number }
  azimuth: number
  distance: number
}

export type EngineEvents = {
  onProgress?: (value: number) => void
  onPhase?: (phase: WorldPhase, id: LocationId | null) => void
  onHover?: (id: LocationId | null) => void
  onSelect?: (id: LocationId) => void
  onFrame?: (frame: FrameInfo) => void
  onError?: (error: unknown) => void
}

export type EngineOptions = { quality: 'high' | 'low'; reducedMotion: boolean }

type Tween = { start: number; duration: number; step: (t: number) => void; resolve: () => void }

const MIN_DISTANCE = 14
const MAX_DISTANCE = 300
/** Yield to the browser between build steps. A macrotask (not rAF) so background tabs keep building. */
const yieldTask = () => new Promise<void>((resolve) => setTimeout(resolve, 0))
const FRAME_BUDGET_MS = 1000 / 60

/**
 * Owns the three.js scene for the explorable world. React talks to it through commands
 * (enter, exit, overview, zoom) and listens through EngineEvents. It never touches React state.
 */
export class WorldEngine {
  private container: HTMLElement
  private locations: WorldLocation[]
  private options: EngineOptions
  private events: EngineEvents

  private renderer!: THREE.WebGLRenderer
  private scene = new THREE.Scene()
  private camera = new THREE.PerspectiveCamera(32, 1, 0.5, 1000)
  private controls!: MapControls
  private materials!: SharedMaterials
  private environment!: Environment
  private buildings = new Map<LocationId, BuildingHandle>()
  private hitTargets: THREE.Mesh[] = []
  private raycaster = new THREE.Raycaster()
  private pointer = new THREE.Vector2()

  private hover = new Map<LocationId, number>()
  private open = new Map<LocationId, number>()
  private hovered: LocationId | null = null
  private current: LocationId | null = null
  private phase: WorldPhase = 'loading'
  private token = 0

  private tweens = new Map<string, Tween>()
  private clock = new THREE.Clock()
  private frameId = 0
  private paused = false
  private renderSuspended = false
  private disposed = false
  private cleanup: (() => void)[] = []
  private projected = new THREE.Vector3()

  // Smooth zoom: wheel/button input adds log-scale impulse that is spent over a few frames,
  // zooming about the ground point under the cursor.
  private zoomImpulse = 0
  private zoomAnchor = new THREE.Vector3()
  private ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)

  // Click acknowledgement: building id -> time the pulse started.
  private pulses = new Map<LocationId, number>()

  // Frame pacing and adaptive quality.
  private sun!: THREE.DirectionalLight
  private lastRender = 0
  private nextFrameAt = 0
  private frameCount = 0
  private frameEma = 1000 / 60
  private slowSince = 0
  private quality: 'high' | 'low' = 'high'

  constructor(container: HTMLElement, locations: WorldLocation[], options: EngineOptions, events: EngineEvents) {
    this.container = container
    this.locations = locations
    this.options = options
    this.events = events
  }

  // ---------- Lifecycle ----------

  async init() {
    const { quality } = this.options
    this.quality = quality
    this.renderer = new THREE.WebGLRenderer({ antialias: quality === 'high', powerPreference: 'high-performance' })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, quality === 'high' ? 1.75 : 1.25))
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.05
    this.renderer.shadowMap.enabled = quality === 'high'
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap
    // The world is mostly static: shadows are refreshed on a schedule rather than every frame.
    this.renderer.shadowMap.autoUpdate = false
    this.renderer.shadowMap.needsUpdate = true
    const canvas = this.renderer.domElement
    canvas.style.display = 'block'
    canvas.style.width = '100%'
    canvas.style.height = '100%'
    canvas.style.touchAction = 'none'
    canvas.setAttribute('aria-hidden', 'true')
    this.container.appendChild(canvas)
    this.events.onProgress?.(10)

    this.scene.background = palette.void.clone()
    this.scene.fog = new THREE.Fog(palette.void, 220, 560)
    const pmrem = new THREE.PMREMGenerator(this.renderer)
    const room = new RoomEnvironment()
    this.scene.environment = pmrem.fromScene(room, 0.04).texture
    this.cleanup.push(() => {
      this.scene.environment?.dispose()
      pmrem.dispose()
      room.dispose()
    })

    this.scene.add(new THREE.HemisphereLight(0xcfd8d6, 0x0b0b0c, 0.55))
    const sun = new THREE.DirectionalLight(0xfff1dc, 2.2)
    // Aim the sun at the middle of all islands so one shadow map covers the whole world.
    const worldCenter = islands.reduce((acc, { center }) => [acc[0] + center[0] / islands.length, acc[1] + center[1] / islands.length], [0, 0])
    sun.position.set(worldCenter[0] + 40, 60, worldCenter[1] + 30)
    sun.target.position.set(worldCenter[0], 0, worldCenter[1])
    sun.castShadow = quality === 'high'
    sun.shadow.mapSize.set(2048, 2048)
    const s = ISLAND_RADIUS + 34
    Object.assign(sun.shadow.camera, { left: -s, right: s, top: s, bottom: -s, near: 10, far: 200 })
    sun.shadow.bias = -0.0006
    this.scene.add(sun, sun.target)
    this.sun = sun
    const rim = new THREE.DirectionalLight(palette.teal, 0.5)
    rim.position.set(-50, 20, -40)
    this.scene.add(rim)
    await yieldTask()
    this.events.onProgress?.(25)

    this.materials = createSharedMaterials()
    this.environment = createEnvironment(this.locations, this.materials, this.options)
    this.scene.add(this.environment.root)
    await yieldTask()
    this.events.onProgress?.(45)

    // Construction sites live in their own chunk, fetched only when one is enabled.
    const construction = this.locations.some((location) => location.kind === 'construction') ? await import('./construction') : null
    if (import.meta.env.DEV && construction) {
      validateConstructionPlacement().forEach((problem) => console.warn(`[world] Construction site placement: ${problem}`))
    }

    for (const [index, location] of this.locations.entries()) {
      const building =
        location.kind === 'construction' && construction ? construction.createConstructionSite(location, this.materials) : createBuilding(location, this.materials)
      this.buildings.set(location.id, building)
      this.scene.add(building.group, building.hit)
      this.hitTargets.push(building.hit)
      this.hover.set(location.id, 0)
      this.open.set(location.id, 0)
      this.events.onProgress?.(45 + Math.round(((index + 1) / this.locations.length) * 40))
      await yieldTask()
    }

    this.controls = new MapControls(this.camera, canvas)
    this.controls.enableDamping = !this.options.reducedMotion
    this.controls.dampingFactor = 0.07
    this.controls.screenSpacePanning = false
    this.controls.minDistance = MIN_DISTANCE
    this.controls.maxDistance = MAX_DISTANCE
    this.controls.minPolarAngle = 0.32
    this.controls.maxPolarAngle = 1.2
    this.controls.zoomSpeed = 0.9
    this.controls.panSpeed = 0.9
    this.controls.rotateSpeed = 0.55
    this.controls.keyPanSpeed = 18
    // One finger pans, two fingers pinch and pan. Rotation stays on right-drag so pinching never spins the map.
    this.controls.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_PAN }
    this.controls.listenToKeyEvents(window)

    this.bindEvents(canvas)
    this.resize()
    applyPose(this.camera, this.controls.target, this.overviewPose())
    this.controls.update()

    this.renderer.compile(this.scene, this.camera)
    this.events.onProgress?.(100)
    this.setPhase('overview')
    this.clock.start()
    this.loop()
  }

  dispose() {
    this.disposed = true
    cancelAnimationFrame(this.frameId)
    this.tweens.forEach((tween) => tween.resolve())
    this.tweens.clear()
    this.cleanup.forEach((fn) => fn())
    this.controls?.dispose()
    this.buildings.forEach((building) => building.dispose())
    this.environment?.dispose()
    if (this.materials) Object.values(this.materials).forEach((material) => material.dispose())
    this.renderer?.dispose()
    this.renderer?.domElement.remove()
  }

  // ---------- Commands ----------

  /** Fly to a building, open it, and travel inside. Resolves when the interior should be shown. */
  async enter(id: LocationId) {
    const building = this.buildings.get(id)
    const location = this.locations.find((item) => item.id === id)
    if (!building || !location) return
    const token = ++this.token
    const previous = this.current
    this.current = id
    this.renderSuspended = false
    this.hovered = null
    this.zoomImpulse = 0
    this.pulses.set(id, performance.now())
    this.events.onHover?.(null)

    if (previous && previous !== id) void this.animateOpen(previous, 0, 500)
    this.setPhase('flying', id)
    const from = poseFromCamera(this.camera, this.controls.target)
    const exterior = this.exteriorPose(building, location)
    const travel = from.target.distanceTo(exterior.target)
    // Longer trips take longer and arc higher, so the camera rises over the island instead of skimming roofs.
    const duration = THREE.MathUtils.clamp(700 + travel * 14, 850, 1700)
    const lift = travel < 8 ? travel * 0.3 : Math.min(24, 4 + travel * 0.3)
    await this.animateCamera(exterior, duration, lift)
    if (token !== this.token) return

    this.setPhase('entering', id)
    const inside: CameraPose = { ...exterior, distance: exterior.distance * 0.48, polar: exterior.polar - 0.08 }
    await Promise.all([this.animateOpen(id, 1, 900), this.animateCamera(inside, 950, 0, easeOutQuint)])
    if (token !== this.token) return
    this.setPhase('inside', id)
    // Freeze the frame behind the interior to save battery; resume on exit.
    window.setTimeout(() => {
      if (token === this.token && this.phase === 'inside') this.renderSuspended = true
    }, 700)
  }

  /**
   * Step out of the current building: the roof settles while the camera pulls back up to the
   * world overview, keeping the building in view so the journey reads as one continuous move.
   */
  async exit() {
    const id = this.current
    if (!id) return this.overview()
    const token = ++this.token
    this.renderSuspended = false
    this.zoomImpulse = 0
    this.setPhase('exiting', id)
    await Promise.all([this.animateOpen(id, 0, 800), this.animateCamera(this.overviewPose(), 1300, 6)])
    if (token !== this.token) return
    this.current = null
    this.setPhase('overview', null)
  }

  /** Return to the elevated view of the whole island. */
  async overview() {
    const token = ++this.token
    this.renderSuspended = false
    const previous = this.current
    this.current = null
    if (previous) void this.animateOpen(previous, 0, 700)
    this.setPhase('flying', null)
    await this.animateCamera(this.overviewPose(), 1400, 10)
    if (token !== this.token) return
    this.setPhase('overview', null)
  }

  /** Zoom buttons and keys: zoom about the centre of the view with the same easing as the wheel. */
  zoom(direction: 1 | -1) {
    if (!this.controls?.enabled) return
    this.zoomAnchor.copy(this.controls.target)
    this.zoomImpulse = THREE.MathUtils.clamp(this.zoomImpulse + (direction > 0 ? -0.42 : 0.42), -1.2, 1.2)
  }

  setPaused(paused: boolean) {
    this.paused = paused
    if (!paused) this.clock.getDelta()
  }

  // ---------- Internals ----------

  private setPhase(phase: WorldPhase, id: LocationId | null = this.current) {
    this.phase = phase
    if (this.controls) this.controls.enabled = phase === 'overview' || phase === 'focused'
    this.events.onPhase?.(phase, id)
  }

  /** Frames every island for the current aspect ratio, as seen from the overview direction. */
  private overviewPose(): CameraPose {
    const aspect = this.camera.aspect || 1
    // Lay the islands out along the screen's long axis: side by side on landscape, stacked on portrait.
    const [a, b] = islands
    const dx = b ? b.center[0] - a.center[0] : 1
    const dz = b ? b.center[1] - a.center[1] : 0
    const length = Math.hypot(dx, dz) || 1
    const azimuth = aspect >= 1 ? Math.atan2(-dz / length, dx / length) : Math.atan2(-dx / length, -dz / length)
    const halfV = THREE.MathUtils.degToRad(this.camera.fov / 2)
    const halfH = Math.atan(Math.tan(halfV) * aspect)
    // Screen axes on the ground plane for this azimuth.
    const right = new THREE.Vector2(Math.cos(azimuth), -Math.sin(azimuth))
    const depth = new THREE.Vector2(-Math.sin(azimuth), -Math.cos(azimuth))
    let minR = Infinity
    let maxR = -Infinity
    let minD = Infinity
    let maxD = -Infinity
    islands.forEach(({ center: [x, z], radius }) => {
      const r = x * right.x + z * right.y
      const d = x * depth.x + z * depth.y
      minR = Math.min(minR, r - radius)
      maxR = Math.max(maxR, r + radius)
      minD = Math.min(minD, d - radius)
      maxD = Math.max(maxD, d + radius)
    })
    const midR = (minR + maxR) / 2
    const midD = (minD + maxD) / 2
    const target = new THREE.Vector3(right.x * midR + depth.x * midD, 0, right.y * midR + depth.y * midD)
    // Seen from above at an angle, depth is foreshortened, so it needs less vertical room.
    const fitWidth = ((maxR - minR) / 2 + 4) / Math.tan(halfH)
    const fitHeight = (((maxD - minD) / 2 + 4) * 0.78) / Math.tan(halfV)
    const distance = THREE.MathUtils.clamp(Math.max(fitWidth, fitHeight) * 1.04, 70, MAX_DISTANCE)
    return { target, azimuth, polar: 0.95, distance }
  }

  private exteriorPose(building: BuildingHandle, location: WorldLocation): CameraPose {
    const aspect = this.camera.aspect || 1
    const base = location.radius * 3.4 + building.height * 0.9
    return {
      target: building.focus.clone(),
      azimuth: THREE.MathUtils.degToRad(location.viewAzimuth),
      polar: 1.02,
      distance: aspect < 0.8 ? base * 1.5 : base,
    }
  }

  /**
   * Elastic bounds: if the view drifts past the islands it eases back over land a little each
   * frame, instead of snapping, so panning near the edge feels soft rather than blocked.
   */
  private applySoftBounds(dt: number) {
    const target = this.controls.target
    const inside = islands.some(({ center: [x, z], radius }) => Math.hypot(target.x - x, target.z - z) <= radius - 2)
    if (inside) return
    let best: { x: number; z: number; d: number } | null = null
    islands.forEach(({ center: [x, z], radius }) => {
      const dx = target.x - x
      const dz = target.z - z
      const length = Math.hypot(dx, dz) || 1
      const limit = radius - 2
      const px = x + (dx / length) * limit
      const pz = z + (dz / length) * limit
      const d = Math.hypot(target.x - px, target.z - pz)
      if (!best || d < best.d) best = { x: px, z: pz, d }
    })
    if (!best) return
    const { x, z } = best
    const k = this.options.reducedMotion ? 1 : 1 - Math.exp(-dt * 7)
    const dx = (x - target.x) * k
    const dz = (z - target.z) * k
    target.x += dx
    target.z += dz
    this.camera.position.x += dx
    this.camera.position.z += dz
  }

  /** Spend part of the pending zoom impulse, zooming about the anchor point on the ground. */
  private applyZoom(dt: number) {
    if (Math.abs(this.zoomImpulse) < 0.0005) {
      this.zoomImpulse = 0
      return
    }
    const step = this.options.reducedMotion ? this.zoomImpulse : this.zoomImpulse * (1 - Math.exp(-dt * 11))
    this.zoomImpulse -= step
    const target = this.controls.target
    const offset = this.camera.position.clone().sub(target)
    const distance = offset.length()
    const next = THREE.MathUtils.clamp(distance * Math.exp(step), MIN_DISTANCE, MAX_DISTANCE)
    if (next === MIN_DISTANCE || next === MAX_DISTANCE) this.zoomImpulse = 0
    const factor = next / distance
    target.x = this.zoomAnchor.x + (target.x - this.zoomAnchor.x) * factor
    target.z = this.zoomAnchor.z + (target.z - this.zoomAnchor.z) * factor
    this.camera.position.copy(target).add(offset.multiplyScalar(factor))
  }

  private runTween(key: string, duration: number, step: (t: number) => void) {
    this.tweens.get(key)?.resolve()
    if (this.options.reducedMotion || duration <= 0) {
      step(1)
      this.tweens.delete(key)
      return Promise.resolve()
    }
    return new Promise<void>((resolve) => {
      const tween: Tween = {
        start: performance.now(),
        duration,
        step,
        resolve: () => {
          this.tweens.delete(key)
          resolve()
        },
      }
      this.tweens.set(key, tween)
    })
  }

  private animateCamera(to: CameraPose, duration: number, lift = 0, ease = easeInOutCubic) {
    const from = poseFromCamera(this.camera, this.controls.target)
    return this.runTween('camera', duration, (t) => applyPose(this.camera, this.controls.target, lerpPose(from, to, ease(t), lift))).then(() => {
      this.controls.update()
    })
  }

  private animateOpen(id: LocationId, to: number, duration: number) {
    const from = this.open.get(id) ?? 0
    return this.runTween(`open:${id}`, duration, (t) => this.open.set(id, THREE.MathUtils.lerp(from, to, easeInOutCubic(t))))
  }

  private bindEvents(canvas: HTMLCanvasElement) {
    let downX = 0
    let downY = 0
    let downTime = 0
    const setPointer = (event: MouseEvent) => {
      const rect = canvas.getBoundingClientRect()
      this.pointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1)
    }
    const pick = (): LocationId | null => {
      this.raycaster.setFromCamera(this.pointer, this.camera)
      const hit = this.raycaster.intersectObjects(this.hitTargets, false)[0]
      return (hit?.object.userData.locationId as LocationId | undefined) ?? null
    }
    const interactive = () => this.phase === 'overview' || this.phase === 'focused'

    const onMove = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse' || !interactive()) return
      setPointer(event)
      const id = pick()
      if (id !== this.hovered) {
        this.hovered = id
        canvas.style.cursor = id ? 'pointer' : 'grab'
        this.events.onHover?.(id)
      }
    }
    const onDown = (event: PointerEvent) => {
      downX = event.clientX
      downY = event.clientY
      downTime = performance.now()
      if (!this.hovered && interactive()) canvas.style.cursor = 'grabbing'
    }
    const onUp = (event: PointerEvent) => {
      if (canvas.style.cursor === 'grabbing') canvas.style.cursor = 'grab'
      if (!interactive()) return
      const moved = Math.hypot(event.clientX - downX, event.clientY - downY)
      if (moved > 6 || performance.now() - downTime > 600) return
      setPointer(event)
      const id = pick()
      if (id) this.events.onSelect?.(id)
    }
    const onLeave = () => {
      if (this.hovered) {
        this.hovered = null
        this.events.onHover?.(null)
      }
    }
    const onVisibility = () => this.setPaused(document.hidden)
    const onContextLost = (event: Event) => {
      event.preventDefault()
      this.events.onError?.(new Error('WebGL context lost'))
    }
    // Wheel zoom is handled here (eased, toward the cursor) instead of by MapControls' stepped dolly.
    // Captured on the container so it runs before the controls' own listener on the canvas.
    const hitPoint = new THREE.Vector3()
    const onWheel = (event: WheelEvent) => {
      if (!this.controls.enabled) return
      event.preventDefault()
      event.stopPropagation()
      setPointer(event)
      this.raycaster.setFromCamera(this.pointer, this.camera)
      if (this.raycaster.ray.intersectPlane(this.ground, hitPoint)) this.zoomAnchor.copy(hitPoint)
      else this.zoomAnchor.copy(this.controls.target)
      const delta = event.deltaMode === 1 ? event.deltaY * 16 : event.deltaY
      this.zoomImpulse = THREE.MathUtils.clamp(this.zoomImpulse + THREE.MathUtils.clamp(delta, -120, 120) * 0.0024, -1.2, 1.2)
    }
    this.container.addEventListener('wheel', onWheel, { passive: false, capture: true })
    this.cleanup.push(() => this.container.removeEventListener('wheel', onWheel, { capture: true }))

    canvas.addEventListener('pointermove', onMove)
    canvas.addEventListener('pointerdown', onDown)
    canvas.addEventListener('pointerup', onUp)
    canvas.addEventListener('pointerleave', onLeave)
    canvas.addEventListener('webglcontextlost', onContextLost)
    document.addEventListener('visibilitychange', onVisibility)
    const observer = new ResizeObserver(() => this.resize())
    observer.observe(this.container)
    canvas.style.cursor = 'grab'
    this.cleanup.push(() => {
      canvas.removeEventListener('pointermove', onMove)
      canvas.removeEventListener('pointerdown', onDown)
      canvas.removeEventListener('pointerup', onUp)
      canvas.removeEventListener('pointerleave', onLeave)
      canvas.removeEventListener('webglcontextlost', onContextLost)
      document.removeEventListener('visibilitychange', onVisibility)
      observer.disconnect()
    })
  }

  /** Lets React highlight a building from outside the canvas (labels, dock, minimap). */
  setHovered(id: LocationId | null) {
    if (this.phase === 'overview' || this.phase === 'focused') this.hovered = id
  }

  private resize() {
    const { clientWidth, clientHeight } = this.container
    if (!clientWidth || !clientHeight) return
    this.renderer.setSize(clientWidth, clientHeight, false)
    this.camera.aspect = clientWidth / clientHeight
    this.camera.updateProjectionMatrix()
    this.renderSuspended = false
  }

  private loop = () => {
    if (this.disposed) return
    this.frameId = requestAnimationFrame(this.loop)
    if (this.paused) return
    const now = performance.now()
    // Cap at ~60 fps: high-refresh displays gain nothing visible here, and the GPU stays cool.
    // An accumulating schedule, so a 120 or 144 Hz display averages a true 60 instead of rounding down.
    if (now < this.nextFrameAt - 1) return
    this.nextFrameAt = Math.max(this.nextFrameAt + FRAME_BUDGET_MS, now - FRAME_BUDGET_MS)
    const interval = now - this.lastRender
    this.lastRender = now
    const dt = Math.min(this.clock.getDelta(), 0.05)
    const time = this.clock.elapsedTime

    this.tweens.forEach((tween) => {
      const t = Math.min(1, (now - tween.start) / tween.duration)
      tween.step(t)
      if (t >= 1) tween.resolve()
    })
    if (this.renderSuspended) return

    if (this.controls.enabled) {
      this.applyZoom(dt)
      this.controls.update()
      this.applySoftBounds(dt)
    }

    const ease = 1 - Math.exp(-dt * 10)
    let index = 0
    this.buildings.forEach((building, id) => {
      const hoverTarget = this.hovered === id ? 1 : 0
      const hover = THREE.MathUtils.lerp(this.hover.get(id) ?? 0, hoverTarget, ease)
      this.hover.set(id, hover)
      building.update({ hover, open: this.open.get(id) ?? 0, time: this.options.reducedMotion ? 0 : time })

      // Click acknowledgement: a quick swell of the building and its ring.
      const started = this.pulses.get(id)
      let pulse = 0
      if (started !== undefined) {
        const p = (now - started) / 420
        if (p >= 1) this.pulses.delete(id)
        else pulse = Math.sin(Math.PI * p)
      }
      building.group.scale.setScalar(1 + pulse * 0.045)

      // Rings breathe gently so every enterable building reads as interactive.
      const breathe = this.options.reducedMotion ? 0.5 : 0.5 + 0.5 * Math.sin(time * 1.4 + index * 0.9)
      const ring = this.environment.plazaRings.get(id)
      if (ring) ring.opacity = Math.min(1, 0.12 + breathe * 0.1 + hover * 0.7 + pulse * 0.6 + (this.current === id ? 0.4 : 0))
      index += 1
    })
    this.environment.update(time)

    this.frameCount += 1
    if (this.sun.castShadow && this.frameCount % 3 === 0) this.renderer.shadowMap.needsUpdate = true
    this.renderer.render(this.scene, this.camera)
    this.adaptQuality(interval, now)
    this.emitFrame()
  }

  /** Steps quality down (pixel ratio, then shadows) if frames stay slow for two seconds. */
  private adaptQuality(interval: number, now: number) {
    if (interval > 200) return // tab switches and pauses are not slow frames
    this.frameEma += (interval - this.frameEma) * 0.05
    if (this.frameEma < 26) {
      this.slowSince = 0
      return
    }
    if (!this.slowSince) {
      this.slowSince = now
      return
    }
    if (now - this.slowSince < 2000) return
    this.slowSince = 0
    const ratio = this.renderer.getPixelRatio()
    if (ratio > 1) {
      this.renderer.setPixelRatio(Math.max(1, ratio - 0.25))
      this.resize()
    } else if (this.sun.castShadow) {
      this.sun.castShadow = false
      this.quality = 'low'
    }
  }

  /** Development-only diagnostics, read from the browser console. */
  debugInfo() {
    return {
      quality: this.quality,
      pixelRatio: this.renderer.getPixelRatio(),
      shadows: this.sun.castShadow,
      frameMs: Math.round(this.frameEma * 10) / 10,
      drawCalls: this.renderer.info.render.calls,
      triangles: this.renderer.info.render.triangles,
      geometries: this.renderer.info.memory.geometries,
      textures: this.renderer.info.memory.textures,
      phase: this.phase,
    }
  }

  private emitFrame() {
    if (!this.events.onFrame) return
    const width = this.container.clientWidth
    const height = this.container.clientHeight
    const labels: LabelFrame[] = []
    this.buildings.forEach((building, id) => {
      this.projected.copy(building.anchor).project(this.camera)
      const visible = this.projected.z < 1 && Math.abs(this.projected.x) < 1.1 && Math.abs(this.projected.y) < 1.1
      labels.push({ id, x: (this.projected.x * 0.5 + 0.5) * width, y: (-this.projected.y * 0.5 + 0.5) * height, visible, depth: this.projected.z })
    })
    const pose = poseFromCamera(this.camera, this.controls.target)
    this.events.onFrame({ labels, target: { x: pose.target.x, z: pose.target.z }, azimuth: pose.azimuth, distance: pose.distance })
  }
}
