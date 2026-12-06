import type { FrameInfo } from '../engine/WorldEngine'

export type FrameListener = (frame: FrameInfo) => void
export type Subscribe = (listener: FrameListener) => () => void

/** Per-frame camera data flows to labels and the minimap through this bus, bypassing React state. */
export function createFrameBus() {
  const listeners = new Set<FrameListener>()
  return {
    emit: (frame: FrameInfo) => listeners.forEach((listener) => listener(frame)),
    subscribe: ((listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    }) as Subscribe,
  }
}
