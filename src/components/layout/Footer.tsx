import { Link } from 'react-router-dom'
import { PiArrowUpRight, PiEnvelopeSimple, PiMapPin, PiPhone } from 'react-icons/pi'
import { company } from '../../data/company'
import { legalLinks } from '../../data/navigation'
import BrandMark from '../ui/BrandMark'

const mainPaths = [
  { label: 'Services', href: '/services' },
  { label: 'Products', href: '/products' },
  { label: 'Live demos', href: '/demo' },
  { label: 'Industries', href: '/industries' },
  { label: 'Work', href: '/work' },
  { label: 'About', href: '/about' },
  { label: 'Insights', href: '/insights' },
]

export default function Footer() {
  const year = new Date().getFullYear()
  return (
    <footer className="relative border-t border-[var(--color-line)] bg-[var(--color-bg-raised)]">
      <div className="section-shell pb-24 pt-16 sm:pb-20 sm:pt-20">
        <div className="grid gap-12 lg:grid-cols-[1fr_auto] lg:items-end">
          <div className="max-w-md">
            <Link to="/" aria-label="Qode27 home" className="inline-flex rounded-lg">
              <BrandMark />
            </Link>
            <p className="mt-6 text-base text-[var(--color-muted)]">
              Business software, SaaS platforms, and custom systems for organisations that need clarity in daily operations.
            </p>
            <Link to="/contact" className="btn btn-primary mt-8">
              Discuss your project <PiArrowUpRight aria-hidden="true" />
            </Link>
          </div>

          <ul className="grid gap-3 text-sm text-[var(--color-muted)]">
            <li>
              <a href={company.emailHref} className="inline-flex items-center gap-3 transition-colors duration-300 hover:text-white">
                <PiEnvelopeSimple aria-hidden="true" /> {company.email}
              </a>
            </li>
            <li>
              <a href={company.phoneHref} className="inline-flex items-center gap-3 transition-colors duration-300 hover:text-white">
                <PiPhone aria-hidden="true" /> {company.phoneDisplay}
              </a>
            </li>
            <li className="inline-flex items-center gap-3">
              <PiMapPin aria-hidden="true" /> {company.location}
            </li>
          </ul>
        </div>

        <nav aria-label="Footer" className="mt-16 border-t border-[var(--color-line)] pt-8">
          <ul className="flex flex-wrap gap-x-8 gap-y-3">
            {mainPaths.map((link) => (
              <li key={link.href}>
                <Link to={link.href} className="text-sm font-medium text-[var(--color-fg)] transition-colors duration-300 hover:text-white">
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div className="mt-8 flex flex-col gap-4 text-sm text-[var(--color-subtle)] sm:flex-row sm:items-center sm:justify-between">
          <p>© {year} Qode27. All rights reserved.</p>
          <ul className="flex gap-6">
            {legalLinks.map((link) => (
              <li key={link.href}>
                <Link to={link.href} className="transition-colors duration-300 hover:text-white">
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </footer>
  )
}
