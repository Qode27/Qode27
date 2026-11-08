import { useCallback, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion as Motion, useReducedMotion } from 'framer-motion'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { PiArrowRight, PiCaretDown } from 'react-icons/pi'
import { navGroups, primaryLinks, type NavGroup } from '../../data/navigation'
import { useScrolled } from '../../hooks/useScrolled'
import BrandMark from '../ui/BrandMark'

const EASE = [0.22, 1, 0.36, 1] as const

function isGroupActive(group: NavGroup, pathname: string) {
  if (pathname.startsWith(group.href) && group.href !== '/') return true
  return group.links.some((link) => pathname === link.href || pathname.startsWith(`${link.href}/`))
}

function MegaPanel({ group, onNavigate }: { group: NavGroup; onNavigate: () => void }) {
  const reduce = useReducedMotion()
  const dense = group.links.length > 6
  return (
    <Motion.div
      id={`mega-${group.id}`}
      initial={reduce ? { opacity: 0 } : { opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.3, ease: EASE }}
      className="absolute inset-x-0 top-full px-4 pt-2"
    >
      <div className="mx-auto grid max-w-7xl gap-8 rounded-2xl bg-[var(--color-surface)] p-6 shadow-[0_32px_64px_-24px_rgba(0,0,0,0.8)] lg:grid-cols-[15rem_1fr] lg:p-8">
        <div className="flex flex-col justify-between gap-6 border-b border-[var(--color-line)] pb-6 lg:border-b-0 lg:border-r lg:pb-0 lg:pr-8">
          <div>
            <p className="eyebrow eyebrow--plain">{group.intro.title}</p>
            <p className="mt-3 text-sm text-[var(--color-muted)]">{group.intro.text}</p>
          </div>
          <div className="flex flex-col gap-2">
            {(group.footerLinks ?? [{ label: `Explore ${group.label.toLowerCase()}`, href: group.href }]).map((link) => (
              <Link key={link.href} to={link.href} onClick={onNavigate} className="link-arrow">
                {link.label} <PiArrowRight aria-hidden="true" />
              </Link>
            ))}
          </div>
        </div>
        <ul className={`grid gap-1 ${dense ? 'sm:grid-cols-2 xl:grid-cols-3' : 'sm:grid-cols-2'}`}>
          {group.links.map((link) => (
            <li key={link.href}>
              <NavLink
                to={link.href}
                onClick={onNavigate}
                className={({ isActive }) =>
                  `group block rounded-lg px-4 py-3 transition-colors duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[var(--color-surface-2)] ${
                    isActive ? 'bg-[var(--color-surface-2)]' : ''
                  }`
                }
              >
                <span className="flex items-center justify-between gap-3 text-base font-medium text-white">
                  {link.label}
                  <PiArrowRight
                    aria-hidden="true"
                    className="h-4 w-4 -translate-x-1 opacity-0 transition duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-0 group-hover:opacity-100"
                  />
                </span>
                {link.description ? <span className="mt-1 block text-sm text-[var(--color-subtle)]">{link.description}</span> : null}
              </NavLink>
            </li>
          ))}
        </ul>
      </div>
    </Motion.div>
  )
}

function MobileMenu({ onClose, pathname }: { onClose: () => void; pathname: string }) {
  const [expanded, setExpanded] = useState<string | null>(() => navGroups.find((group) => isGroupActive(group, pathname))?.id ?? null)
  const panelRef = useRef<HTMLDivElement>(null)
  const reduce = useReducedMotion()

  useEffect(() => {
    panelRef.current?.querySelector<HTMLElement>('button, a')?.focus()
  }, [])

  const item = {
    hidden: reduce ? { opacity: 0 } : { opacity: 0, y: 8 },
    show: { opacity: 1, y: 0, transition: { duration: 0.3, ease: EASE } },
  }

  return (
    <Motion.div
      ref={panelRef}
      id="mobile-menu"
      role="dialog"
      aria-modal="true"
      aria-label="Site navigation"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.3, ease: EASE }}
      className="fixed inset-x-0 bottom-0 top-0 z-40 overflow-y-auto bg-[var(--color-bg)] pt-24 lg:hidden"
    >
      <nav aria-label="Mobile" className="section-shell flex min-h-full flex-col pb-12">
        <Motion.ul
          initial="hidden"
          animate="show"
          variants={{ show: { transition: { staggerChildren: 0.06 } } }}
          className="divide-y divide-[var(--color-line)] border-b border-[var(--color-line)]"
        >
          {navGroups.map((group) => {
            const open = expanded === group.id
            return (
              <Motion.li key={group.id} variants={item}>
                <button
                  type="button"
                  aria-expanded={open}
                  aria-controls={`m-${group.id}`}
                  onClick={() => setExpanded(open ? null : group.id)}
                  className="flex w-full items-center justify-between py-4 text-left text-2xl font-semibold tracking-tight"
                >
                  {group.label}
                  <PiCaretDown aria-hidden="true" className={`h-5 w-5 transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${open ? 'rotate-180' : ''}`} />
                </button>
                <ul id={`m-${group.id}`} hidden={!open} className="grid gap-1 pb-4">
                  {[...group.links, ...(group.footerLinks ?? [])].map((link) => (
                    <li key={link.href}>
                      <NavLink
                        to={link.href}
                        onClick={onClose}
                        className={({ isActive }) =>
                          `block rounded-lg px-3 py-2 text-base ${isActive ? 'bg-[var(--color-surface)] text-white' : 'text-[var(--color-muted)]'}`
                        }
                      >
                        {link.label}
                      </NavLink>
                    </li>
                  ))}
                </ul>
              </Motion.li>
            )
          })}
          {primaryLinks.map((link) => (
            <Motion.li key={link.href} variants={item}>
              <NavLink to={link.href} onClick={onClose} className="block py-4 text-2xl font-semibold tracking-tight">
                {link.label}
              </NavLink>
            </Motion.li>
          ))}
        </Motion.ul>
        <div className="mt-auto grid gap-3 pt-10">
          <Link to="/contact" onClick={onClose} className="btn btn-primary w-full">
            Discuss your project <PiArrowRight aria-hidden="true" />
          </Link>
          <Link to="/demo" onClick={onClose} className="link-arrow justify-center py-2">
            Try a live demo <PiArrowRight aria-hidden="true" />
          </Link>
        </div>
      </nav>
    </Motion.div>
  )
}

/** Two bars that morph between a menu glyph and a close glyph. */
function MenuGlyph({ open }: { open: boolean }) {
  const bar = 'absolute left-1/2 h-[1.5px] w-5 -translate-x-1/2 rounded-full bg-current transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]'
  return (
    <span aria-hidden="true" className="relative block h-5 w-5">
      <span className={`${bar} top-1/2 ${open ? '-translate-y-1/2 rotate-45' : '-translate-y-[4px]'}`} />
      <span className={`${bar} top-1/2 ${open ? '-translate-y-1/2 -rotate-45' : 'translate-y-[3px]'}`} />
    </span>
  )
}

export default function Navbar() {
  const scrolled = useScrolled(12)
  const { pathname } = useLocation()
  const [openGroup, setOpenGroup] = useState<string | null>(null)
  const [mobileOpen, setMobileOpen] = useState(false)
  const headerRef = useRef<HTMLElement>(null)
  const closeTimer = useRef<number | undefined>(undefined)
  const [lastPath, setLastPath] = useState(pathname)

  // Close menus on navigation.
  if (lastPath !== pathname) {
    setLastPath(pathname)
    setOpenGroup(null)
    setMobileOpen(false)
  }

  // Lock page scroll only while the mobile-menu is open (released immediately on close, not after the exit animation).
  useEffect(() => {
    if (!mobileOpen) return
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previousOverflow
    }
  }, [mobileOpen])

  const closeAll = useCallback(() => {
    setOpenGroup(null)
    setMobileOpen(false)
  }, [])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      if (openGroup) {
        headerRef.current?.querySelector<HTMLButtonElement>(`[data-trigger="${openGroup}"]`)?.focus()
      }
      if (mobileOpen) {
        headerRef.current?.querySelector<HTMLButtonElement>('[data-mobile-trigger]')?.focus()
      }
      closeAll()
    }
    const onPointerDown = (event: PointerEvent) => {
      if (headerRef.current && !headerRef.current.contains(event.target as Node)) setOpenGroup(null)
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onPointerDown)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onPointerDown)
    }
  }, [openGroup, mobileOpen, closeAll])

  const scheduleClose = () => {
    window.clearTimeout(closeTimer.current)
    closeTimer.current = window.setTimeout(() => setOpenGroup(null), 140)
  }
  const cancelClose = () => window.clearTimeout(closeTimer.current)

  const raised = scrolled || openGroup !== null
  const active = navGroups.find((group) => group.id === openGroup)

  return (
    <header ref={headerRef} className="fixed inset-x-0 top-0 z-50 px-4 pt-3" onMouseLeave={scheduleClose} onMouseEnter={cancelClose}>
      {/* Floating bar. The blur lives on a sibling layer: a backdrop-filter ancestor breaks the mega panel's compositing in Chromium. */}
      <div className="relative z-50 mx-auto max-w-7xl">
        <div
          aria-hidden="true"
          className={`absolute inset-0 -z-10 rounded-2xl backdrop-blur-xl transition-colors duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            raised || mobileOpen ? 'bg-[rgba(24,24,24,0.82)]' : 'bg-[rgba(24,24,24,0.5)]'
          }`}
        />
        <div className="flex h-14 items-center justify-between gap-6 pl-4 pr-2">
          <Link to="/" className="rounded-lg" aria-label="Qode27 home">
            <BrandMark />
          </Link>

          <nav aria-label="Primary" className="hidden lg:block">
            <ul className="flex items-center gap-1">
              {navGroups.map((group) => {
                const isOpen = openGroup === group.id
                const isActive = isGroupActive(group, pathname)
                return (
                  <li key={group.id} onMouseEnter={() => setOpenGroup(group.id)}>
                    <button
                      type="button"
                      data-trigger={group.id}
                      aria-expanded={isOpen}
                      aria-controls={`mega-${group.id}`}
                      onClick={() => setOpenGroup(isOpen ? null : group.id)}
                      className={`relative inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                        isOpen || isActive ? 'bg-[var(--color-surface-2)] text-white' : 'text-[var(--color-muted)] hover:text-white'
                      }`}
                    >
                      {group.label}
                      <PiCaretDown
                        aria-hidden="true"
                        className={`h-3 w-3 transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${isOpen ? 'rotate-180' : ''}`}
                      />
                      {isActive ? <span className="sr-only">(current section)</span> : null}
                    </button>
                  </li>
                )
              })}
              {primaryLinks.map((link) => (
                <li key={link.href} onMouseEnter={() => setOpenGroup(null)}>
                  <NavLink
                    to={link.href}
                    className={({ isActive }) =>
                      `inline-flex rounded-lg px-3 py-2 text-sm font-medium transition-colors duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                        isActive ? 'bg-[var(--color-surface-2)] text-white' : 'text-[var(--color-muted)] hover:text-white'
                      }`
                    }
                  >
                    {link.label}
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>

          <div className="flex items-center gap-2">
            <Link to="/contact" className="btn btn-primary btn-sm hidden sm:inline-flex">
              Discuss your project
            </Link>
            <button
              type="button"
              data-mobile-trigger
              aria-expanded={mobileOpen}
              aria-controls="mobile-menu"
              aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
              onClick={() => setMobileOpen((value) => !value)}
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-white transition-colors duration-300 hover:bg-[var(--color-surface-2)] active:scale-[0.98] lg:hidden"
            >
              <MenuGlyph open={mobileOpen} />
            </button>
          </div>
        </div>
      </div>

      <AnimatePresence>{active ? <MegaPanel key={active.id} group={active} onNavigate={closeAll} /> : null}</AnimatePresence>
      <AnimatePresence>{mobileOpen ? <MobileMenu onClose={closeAll} pathname={pathname} /> : null}</AnimatePresence>
    </header>
  )
}
