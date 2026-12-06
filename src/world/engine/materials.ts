import * as THREE from 'three'

/** World palette: black, charcoal, gold, and teal. */
export const palette = {
  void: new THREE.Color('#050506'),
  stone: new THREE.Color('#18181b'),
  rock: new THREE.Color('#0f0f11'),
  charcoal: new THREE.Color('#1f1f23'),
  graphite: new THREE.Color('#2b2b30'),
  concrete: new THREE.Color('#3a3a40'),
  path: new THREE.Color('#2a2a2f'),
  lawn: new THREE.Color('#0f2a27'),
  foliage: new THREE.Color('#1c4a43'),
  gold: new THREE.Color('#b8892f'),
  teal: new THREE.Color('#2ec4b0'),
  tealDeep: new THREE.Color('#0d2a27'),
  glass: new THREE.Color('#0c1517'),
}

export type SharedMaterials = ReturnType<typeof createSharedMaterials>

/** Materials shared by every building. Per-building accent materials are cloned so hover glow stays local. */
export function createSharedMaterials() {
  return {
    stone: new THREE.MeshStandardMaterial({ color: palette.stone, roughness: 0.92, metalness: 0.05 }),
    rock: new THREE.MeshStandardMaterial({ color: palette.rock, roughness: 1, metalness: 0, flatShading: true }),
    charcoal: new THREE.MeshStandardMaterial({ color: palette.charcoal, roughness: 0.8, metalness: 0.15 }),
    graphite: new THREE.MeshStandardMaterial({ color: palette.graphite, roughness: 0.6, metalness: 0.3 }),
    concrete: new THREE.MeshStandardMaterial({ color: palette.concrete, roughness: 0.85, metalness: 0.05 }),
    path: new THREE.MeshStandardMaterial({ color: palette.path, roughness: 0.95, metalness: 0 }),
    lawn: new THREE.MeshStandardMaterial({ color: palette.lawn, roughness: 1, metalness: 0 }),
    foliage: new THREE.MeshStandardMaterial({ color: palette.foliage, roughness: 0.9, metalness: 0, flatShading: true }),
    gold: new THREE.MeshStandardMaterial({ color: palette.gold, roughness: 0.38, metalness: 0.85 }),
    glass: new THREE.MeshStandardMaterial({ color: palette.glass, roughness: 0.12, metalness: 0.9, envMapIntensity: 1.3 }),
    lampGlow: new THREE.MeshBasicMaterial({ color: palette.gold }),
    hit: new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }),
  }
}

/** Emissive teal used for windows, signs, and screens. Cloned per building so hover only lights that building. */
export function createAccentMaterial() {
  return new THREE.MeshStandardMaterial({
    color: palette.tealDeep,
    emissive: palette.teal,
    emissiveIntensity: 0.9,
    roughness: 0.4,
    metalness: 0.2,
  })
}
