import { PiArrowUpRight } from 'react-icons/pi'
import { liveApps } from '../../data/liveApps'
import Reveal from '../ui/Reveal'

type LiveAppsSectionProps = {
  eyebrow?: string
  title?: string
  text?: string
  className?: string
}

/** Outbound cards for products deployed on their own subdomains. */
export default function LiveAppsSection({
  eyebrow = 'Live products',
  title = 'Running in production, on their own domains.',
  text = 'Open any of these in a new tab and use them as a customer would.',
  className = 'section rule-top',
}: LiveAppsSectionProps) {
  return (
    <section className={className} aria-labelledby="live-apps-heading">
      <div className="section-shell">
        <Reveal className="max-w-3xl">
          <p className="eyebrow">{eyebrow}</p>
          <h2 id="live-apps-heading" className="display-md mt-6">
            {title}
          </h2>
          <p className="lede mt-6">{text}</p>
        </Reveal>

        <ul className="mt-12 grid gap-3 md:grid-cols-2 md:[&>*:first-child]:col-span-2">
          {liveApps.map((app, index) => (
            <li key={app.url}>
              <Reveal delay={index * 0.06} className="h-full">
                <a
                  href={app.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="surface surface-interactive group flex h-full flex-col p-8"
                  aria-label={`${app.name}, opens ${app.domain} in a new tab`}
                >
                  <div className="flex items-start justify-between gap-4">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--color-surface-2)] text-[var(--color-accent)]">
                      <app.icon aria-hidden="true" className="h-5 w-5" />
                    </span>
                    <span className="chip">Live</span>
                  </div>
                  <p className="mono mt-8 text-xs tracking-wide text-[var(--color-subtle)]">{app.category}</p>
                  <h3 className="mt-2 text-xl font-semibold tracking-tight text-white">{app.name}</h3>
                  <p className="mt-2 flex-1 text-base text-[var(--color-muted)]">{app.description}</p>
                  <span className="link-arrow mt-8">
                    {app.domain} <PiArrowUpRight aria-hidden="true" />
                  </span>
                </a>
              </Reveal>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
