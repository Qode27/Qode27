import type { ReactNode } from 'react'
import { motion as Motion } from 'framer-motion'
import { Link } from 'react-router-dom'
import { PiArrowRight, PiArrowUpRight } from 'react-icons/pi'

const EASE = [0.22, 1, 0.36, 1] as const

/** Container whose direct Room children reveal one after another as the interior opens. */
export function Rooms({ children }: { children: ReactNode }) {
  return (
    <Motion.div initial="hidden" animate="show" variants={{ show: { transition: { staggerChildren: 0.08, delayChildren: 0.15 } } }} className="grid gap-12">
      {children}
    </Motion.div>
  )
}

/** One "room" inside a building: a titled block that rises into view. */
export function Room({ label, title, children }: { label: string; title?: string; children: ReactNode }) {
  return (
    <Motion.section
      variants={{ hidden: { opacity: 0, y: 16 }, show: { opacity: 1, y: 0, transition: { duration: 0.6, ease: EASE } } }}
      aria-label={label}
    >
      <p className="mono text-xs tracking-wide text-[#d6b56a]">{label}</p>
      {title ? <h3 className="mt-3 text-2xl font-semibold tracking-tight text-white">{title}</h3> : null}
      <div className="mt-6">{children}</div>
    </Motion.section>
  )
}

export function Tile({ title, text, children }: { title: string; text?: string; children?: ReactNode }) {
  return (
    <div className="rounded-2xl bg-white/[0.04] p-6">
      <p className="font-semibold text-white">{title}</p>
      {text ? <p className="mt-2 text-sm text-[var(--color-muted)]">{text}</p> : null}
      {children}
    </div>
  )
}

type ActionProps = { href: string; children: ReactNode; tone?: 'primary' | 'quiet' }

/** Internal routes use the router; external links open in a new tab. */
export function Action({ href, children, tone = 'quiet' }: ActionProps) {
  const external = /^https?:/.test(href)
  const className =
    tone === 'primary'
      ? 'inline-flex items-center gap-2 rounded-lg bg-[#d6b56a] px-3 py-2 text-base font-semibold text-black transition duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[#e6c77c] active:scale-[0.98]'
      : 'inline-flex items-center gap-2 py-2 text-base font-semibold text-white/80 transition-colors duration-300 hover:text-white'
  const icon = external ? <PiArrowUpRight aria-hidden="true" /> : <PiArrowRight aria-hidden="true" />
  if (external || href.startsWith('mailto:') || href.startsWith('tel:')) {
    return (
      <a href={href} className={className} target={external ? '_blank' : undefined} rel={external ? 'noopener noreferrer' : undefined}>
        {children} {icon}
      </a>
    )
  }
  return (
    <Link to={href} className={className}>
      {children} {icon}
    </Link>
  )
}

export function Actions({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-center gap-x-6 gap-y-3">{children}</div>
}
