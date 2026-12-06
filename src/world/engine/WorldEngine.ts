import * as THREE from 'three'
import { MapControls } from 'three/examples/jsm/controls/MapControls.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { islands, type LocationId, type WorldLocation } from '../locations'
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
const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))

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

  constructor(container: HTMLElement, locations: WorldLocation[], options: EngineOptions, events: EngineEvents) {
    this.container = container
    this.locations = locations
    this.options = options
    this.events = events
  }

  // ---------- Lifecycle ----------

  async init() {
    const { quality } = this.options
    this.renderer = new THREE.WebGLRenderer({ antialias: quality === 'high', powerPreference: 'high-performance' })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, quality === 'high' ? 1.75 : 1.25))
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.05
    this.renderer.shadowMap.enabled = quality === 'high'
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap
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
    const rim = new THREE.DirectionalLight(palette.teal, 0.5)
    rim.position.set(-50, 20, -40)
    this.scene.add(rim)
    await nextFrame()
    this.events.onProgress?.(25)

    this.materials = createSharedMaterials()
    this.environment = createEnvironment(this.locations, this.materials, this.options)
    this.scene.add(this.environment.root)
    await nextFrame()
    this.events.onProgress?.(45)

    for (const [index, location] of this.locations.entries()) {
      const building = createBuilding(location, this.materials)
      this.buildings.set(location.id, building)
      this.scene.add(building.group, building.hit)
      this.hitTargets.push(building.hit)
      this.hover.set(location.id, 0)
      this.open.set(location.id, 0)
      this.events.onProgress?.(45 + Math.round(((index + 1) / this.locations.length) * 40))
      await nextFrame()
    }

    this.controls = new MapControls(this.camera, canvas)
    this.controls.enableDamping = !this.options.reducedMotion
    this.controls.dampingFactor = 0.08
    this.controls.screenSpacePanning = false
    this.controls.minDistance = MIN_DISTANCE
    this.controls.maxDistance = MAX_DISTANCE
    this.controls.minPolarAngle = 0.32
    this.controls.maxPolarAngle = 1.2
    this.controls.zoomSpeed = 0.9
    this.controls.panSpeed = 0.9
    this.controls.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE }
    this.controls.addEventListener('change', this.clampTarget)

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
    this.events.onHover?.(null)

    if (previous && previous !== id) void this.animateOpen(previous, 0, 500)
    this.setPhase('flying', id)
    const from = poseFromCamera(this.camera, this.controls.target)
    const exterior = this.exteriorPose(building, location)
    const travel = from.target.distanceTo(exterior.target)
    await this.animateCamera(exterior, THREE.MathUtils.clamp(900 + travel * 22, 1000, 1900), Math.min(18, travel * 0.35))
    if (token !== this.token) return

    this.setPhase('entering', id)
    const inside: CameraPose = { ...exterior, distance: exterior.distance * 0.48, polar: exterior.polar - 0.08 }
    await Promise.all([this.animateOpen(id, 1, 1000), this.animateCamera(inside, 1100, 0, easeOutQuint)])
    if (token !== this.token) return
    this.setPhase('inside', id)
    // Freeze the frame behind the interior to save battery; resume on exit.
    window.setTimeout(() => {
      if (token === this.token && this.phase === 'inside') this.renderSuspended = true
    }, 700)
  }

  /** Step out of the current building to its exterior view. */
  async exit() {
    const id = this.current
    if (!id) return this.overview()
    const building = this.buildings.get(id)
    const location = this.locations.find((item) => item.id === id)
    if (!building || !location) return
    const token = ++this.token
    this.renderSuspended = false
    this.setPhase('exiting', id)
    await Promise.all([this.animateOpen(id, 0, 800), this.animateCamera(this.exteriorPose(building, location), 900)])
    if (token !== this.token) return
    this.setPhase('focused', id)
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

  zoom(direction: 1 | -1) {
    if (this.phase === 'inside' || this.phase === 'entering') return
    const pose = poseFromCamera(this.camera, this.controls.target)
    const distance = THREE.MathUtils.clamp(pose.distance * (direction > 0 ? 0.7 : 1.42), MIN_DISTANCE, MAX_DISTANCE)
    void this.animateCamera({ ...pose, distance }, 450)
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

  /** Keeps the pan target over land: inside the nearest island, or anywhere along the bridge corridor. */
  private clampTarget = () => {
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
    const dx = x - target.x
    const dz = z - target.z
    target.x += dx
    target.z += dz
    this.camera.position.x += dx
    this.camera.position.z += dz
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
    const setPointer = (event: PointerEvent) => {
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
    }
    const onUp = (event: PointerEvent) => {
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
    const dt = Math.min(this.clock.getDelta(), 0.05)
    const time = this.clock.elapsedTime
    const now = performance.now()

    this.tweens.forEach((tween) => {
      const t = Math.min(1, (now - tween.start) / tween.duration)
      tween.step(t)
      if (t >= 1) tween.resolve()
    })
    if (this.renderSuspended) return

    if (this.controls.enabled) this.controls.update()
    const ease = 1 - Math.exp(-dt * 10)
    this.buildings.forEach((building, id) => {
      const hoverTarget = this.hovered === id ? 1 : 0
      const hover = THREE.MathUtils.lerp(this.hover.get(id) ?? 0, hoverTarget, ease)
      this.hover.set(id, hover)
      building.update({ hover, open: this.open.get(id) ?? 0, time: this.options.reducedMotion ? 0 : time })
      const ring = this.environment.plazaRings.get(id)
      if (ring) ring.opacity = 0.18 + hover * 0.7 + (this.current === id ? 0.4 : 0)
    })
    this.environment.update(time)
    this.renderer.render(this.scene, this.camera)
    this.emitFrame()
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
