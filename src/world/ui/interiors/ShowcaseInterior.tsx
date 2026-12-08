import { liveApps } from '../../../data/liveApps'
import { products } from '../../../data/products'
import { scenarios } from '../../../data/work'
import { Action, Actions, Room, Rooms } from './InteriorKit'

export default function ShowcaseInterior() {
  const demos = products.filter((product) => product.demoHref)
  return (
    <Rooms>
      <Room label="Main gallery" title="Products running in production.">
        <p className="text-base text-[var(--color-muted)]">
          Each monolith outside stands for one of these live apps. Each has its own building in the city: the Pharmacy store and Inventory in the Pharmaceutical district, and Auto in the Automotive district.
        </p>
        <ul className="mt-6 grid gap-3">
          {liveApps.map((app) => (
            <li key={app.url} className="flex flex-col gap-3 rounded-2xl bg-white/[0.04] p-6 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-4">
                <app.icon aria-hidden="true" className="mt-1 h-5 w-5 shrink-0 text-[#2ec4b0]" />
                <div>
                  <p className="font-semibold text-white">
                    {app.brand} · {app.name}
                  </p>
                  <p className="mt-1 text-sm text-[var(--color-muted)]">{app.description}</p>
                </div>
              </div>
              <Actions>
                <Action href={`/?at=${app.slug}`}>Visit the building</Action>
                <Action href={app.url}>{app.domain}</Action>
              </Actions>
            </li>
          ))}
        </ul>
      </Room>
      <Room label="Demo wing" title={`${demos.length} interactive demos, sample data only.`}>
        <ul className="flex flex-wrap gap-2">
          {demos.map((product) => (
            <li key={product.slug}>
              <Action href={product.demoHref!}>{product.label}</Action>
            </li>
          ))}
        </ul>
      </Room>
      <Room label="Archive" title="Situations we design for.">
        <p className="mb-6 text-sm text-[var(--color-subtle)]">Illustrative scenarios, not client case studies.</p>
        <ul className="grid gap-3">
          {scenarios.slice(0, 4).map((item) => (
            <li key={item.scenario} className="rounded-2xl bg-white/[0.04] p-6">
              <p className="font-semibold text-white">{item.scenario}</p>
              <p className="mt-2 text-sm text-[var(--color-muted)]">{item.approach}</p>
            </li>
          ))}
        </ul>
      </Room>
      <Room label="Next">
        <Actions>
          <Action href="/work" tone="primary">
            See all work
          </Action>
          <Action href="/demo">Demo catalogue</Action>
        </Actions>
      </Room>
    </Rooms>
  )
}
