import { PiArrowUpRight, PiCheck } from 'react-icons/pi'
import { getLiveApp } from '../../../data/liveApps'
import { Action, Actions, Room, Rooms } from './InteriorKit'

/**
 * Interior for a product that runs on its own subdomain. It introduces the product and sends
 * visitors to the real, existing app; nothing of the app itself is rebuilt here.
 */
export default function SolutionInterior({ slug }: { slug: 'pharma' | 'inventory' | 'auto' }) {
  const app = getLiveApp(slug)
  if (!app) return null

  return (
    <Rooms>
      <Room label={`${app.brand} · ${app.category}`} title={app.name}>
        <p className="text-base text-[var(--color-muted)]">{app.intro}</p>
        <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
          <a
            href={app.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 rounded-lg bg-[#d6b56a] px-3 py-2 text-base font-semibold text-black transition duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[#e6c77c] active:scale-[0.98]"
          >
            {app.cta} <PiArrowUpRight aria-hidden="true" />
          </a>
          <span className="text-sm text-white/50">Opens {app.domain} in a new tab</span>
        </div>
      </Room>

      <Room label="Preview" title="The live product, as visitors see it.">
        <figure className="overflow-hidden rounded-2xl bg-white/[0.04]">
          <div className="flex items-center gap-3 px-4 py-3" aria-hidden="true">
            <span className="flex gap-2">
              <span className="h-2 w-2 rounded-full bg-white/20" />
              <span className="h-2 w-2 rounded-full bg-white/20" />
              <span className="h-2 w-2 rounded-full bg-white/20" />
            </span>
            <span className="mono mx-auto truncate rounded-md bg-black/40 px-3 py-1 text-xs text-white/60">{app.domain}</span>
          </div>
          <a href={app.url} target="_blank" rel="noopener noreferrer" className="block">
            <img
              src={app.screenshot}
              alt={`Screenshot of the ${app.name} home page at ${app.domain}`}
              width={1280}
              height={800}
              loading="lazy"
              decoding="async"
              ref={(img) => {
                if (img?.complete) img.dataset.loaded = 'true'
              }}
              onLoad={(event) => {
                event.currentTarget.dataset.loaded = 'true'
              }}
              className="block aspect-[16/10] h-auto w-full bg-white/[0.03] opacity-0 transition-opacity duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] data-[loaded=true]:opacity-100"
            />
          </a>
          <figcaption className="px-4 py-3 text-xs text-white/50">Screenshot of the public demo. It uses sample data.</figcaption>
        </figure>
      </Room>

      <Room label="Inside the product" title="What you can try.">
        <ul className="grid gap-2">
          {app.highlights.map((item) => (
            <li key={item} className="flex items-start gap-3 rounded-xl bg-white/[0.04] p-4 text-white">
              <PiCheck aria-hidden="true" className="mt-1 shrink-0 text-[#2ec4b0]" /> {item}
            </li>
          ))}
        </ul>
      </Room>

      <Room label="Next">
        <Actions>
          <Action href={app.url} tone="primary">
            {app.cta}
          </Action>
          <Action href="/?at=comms">Discuss a similar build</Action>
        </Actions>
      </Room>
    </Rooms>
  )
}
