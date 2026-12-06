import * as THREE from 'three'

/** A camera pose expressed around a look-at target: easier to interpolate into smooth arcs than raw positions. */
export type CameraPose = { target: THREE.Vector3; azimuth: number; polar: number; distance: number }

export const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)
export const easeOutQuint = (t: number) => 1 - Math.pow(1 - t, 5)

const shortestAngle = (from: number, to: number) => {
  let delta = (to - from) % (Math.PI * 2)
  if (delta > Math.PI) delta -= Math.PI * 2
  if (delta < -Math.PI) delta += Math.PI * 2
  return delta
}

export function poseFromCamera(camera: THREE.Camera, target: THREE.Vector3): CameraPose {
  const offset = camera.position.clone().sub(target)
  const distance = offset.length()
  return {
    target: target.clone(),
    distance,
    azimuth: Math.atan2(offset.x, offset.z),
    polar: Math.acos(THREE.MathUtils.clamp(offset.y / distance, -1, 1)),
  }
}

export function applyPose(camera: THREE.PerspectiveCamera, target: THREE.Vector3, pose: CameraPose) {
  target.copy(pose.target)
  const sinPolar = Math.sin(pose.polar)
  camera.position.set(
    pose.target.x + pose.distance * sinPolar * Math.sin(pose.azimuth),
    pose.target.y + pose.distance * Math.cos(pose.polar),
    pose.target.z + pose.distance * sinPolar * Math.cos(pose.azimuth),
  )
  camera.lookAt(pose.target)
}

/**
 * Interpolates between two poses. `lift` raises the camera mid-flight so long journeys arc over
 * the island instead of sliding through buildings.
 */
export function lerpPose(from: CameraPose, to: CameraPose, t: number, lift = 0): CameraPose {
  const arc = Math.sin(Math.PI * t) * lift
  return {
    target: from.target.clone().lerp(to.target, t),
    azimuth: from.azimuth + shortestAngle(from.azimuth, to.azimuth) * t,
    polar: THREE.MathUtils.lerp(from.polar, to.polar, t) - arc * 0.004,
    distance: THREE.MathUtils.lerp(from.distance, to.distance, t) + arc,
  }
}
