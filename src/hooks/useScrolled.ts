import { useEffect, useState } from 'react'

/**
 * True once the page has scrolled past `threshold` pixels.
 * Uses an IntersectionObserver on an invisible sentinel instead of a per-frame scroll listener.
 */
export function useScrolled(threshold = 18): boolean {
  const [scrolled, setScrolled] = useState(false)

  useEffect(() => {
    const sentinel = document.createElement('div')
    sentinel.setAttribute('aria-hidden', 'true')
    Object.assign(sentinel.style, {
      position: 'absolute',
      top: '0',
      left: '0',
      width: '1px',
      height: `${Math.max(1, threshold)}px`,
      pointerEvents: 'none',
      visibility: 'hidden',
    })
    document.body.prepend(sentinel)

    const observer = new IntersectionObserver(([entry]) => setScrolled(!entry.isIntersecting))
    observer.observe(sentinel)

    return () => {
      observer.disconnect()
      sentinel.remove()
    }
  }, [threshold])

  return scrolled
}
