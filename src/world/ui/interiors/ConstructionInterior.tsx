import { PiHardHat, PiInfo } from 'react-icons/pi'
import { constructionStatusLabel, getConstructionSite } from '../../construction'
import { Action, Actions, Room, Rooms } from './InteriorKit'

/** Detail panel for a construction site. Everything here is presented as planned, never as available. */
export default function ConstructionInterior({ siteId }: { siteId: string }) {
  const site = getConstructionSite(siteId)
  if (!site) return null
  const status = constructionStatusLabel[site.status]

  return (
    <Rooms>
      <Room label="Site office" title="What we are building next.">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-2 rounded-md border border-[#d6b56a] bg-[#d6b56a]/10 px-3 py-1 text-sm font-semibold text-[#d6b56a]">
            <PiHardHat aria-hidden="true" /> {status}
          </span>
          {site.estimatedLaunch ? <span className="text-sm text-white/60">{site.estimatedLaunch}</span> : null}
        </div>
        {typeof site.progress === 'number' ? (
          <div className="mt-6">
            <div className="flex justify-between text-xs text-white/60">
              <span>Development progress</span>
              <span className="tabular">{Math.round(site.progress)}%</span>
            </div>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10" role="progressbar" aria-valuenow={Math.round(site.progress)} aria-valuemin={0} aria-valuemax={100}>
              <div className="h-full rounded-full bg-[#d6b56a]" style={{ width: `${Math.min(100, Math.max(0, site.progress))}%` }} />
            </div>
          </div>
        ) : null}
        <p className="mt-6 flex items-start gap-3 rounded-xl bg-white/[0.04] p-4 text-sm text-white/70">
          <PiInfo aria-hidden="true" className="mt-0.5 shrink-0 text-[#2ec4b0]" />
          These are planned product concepts. They are not launched or available yet.
        </p>
      </Room>

      <Room label="On the drawing board" title="Planned applications.">
        <ul className="grid gap-3">
          {site.applications.map((app) => (
            <li key={app.name} className="rounded-2xl bg-white/[0.04] p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <p className="font-semibold text-white">{app.name}</p>
                <span className="mono rounded bg-white/[0.06] px-2 py-1 text-xs text-white/60">Planned</span>
              </div>
              <p className="mt-2 text-sm text-[var(--color-muted)]">{app.description}</p>
            </li>
          ))}
        </ul>
      </Room>

      <Room label="Next">
        <Actions>
          <Action href="/?at=comms" tone="primary">
            Talk to us about {site.short.toLowerCase()} software
          </Action>
          <Action href="/?at=products">See what is live today</Action>
        </Actions>
      </Room>
    </Rooms>
  )
}
