import type { ProductModuleGroup } from '../../data/products'

type ProductInterfaceProps = {
  name: string
  accent: string
  modules: ProductModuleGroup[]
  activeGroup?: number
  className?: string
}

/**
 * A stylised, data-free product window. It shows the real module structure of a
 * product (navigation groups and module names) without inventing figures.
 */
export default function ProductInterface({ name, accent, modules, activeGroup = 0, className = '' }: ProductInterfaceProps) {
  const active = modules[activeGroup] ?? modules[0]
  return (
    <figure
      className={`relative overflow-hidden rounded-2xl bg-[var(--color-surface)] shadow-[0_50px_100px_-30px_rgba(0,0,0,0.8)] ${className}`.trim()}
      aria-label={`${name} interface structure`}
    >
      <div className="flex items-center gap-3 border-b border-[var(--color-line)] px-4 py-3">
        <div className="flex gap-2" aria-hidden="true">
          <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
          <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
          <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
        </div>
        <div className="mono mx-auto truncate rounded-md bg-[var(--color-surface-2)] px-3 py-1 text-xs text-[var(--color-subtle)]">
          qode27 · {name.toLowerCase()}
        </div>
      </div>
      <div className="grid min-h-[20rem] grid-cols-[8.5rem_1fr] sm:grid-cols-[11rem_1fr]">
        <aside className="border-r border-[var(--color-line)] p-3 sm:p-4">
          <div className="mb-4 flex items-center gap-2">
            <span className="h-5 w-5 rounded-md" style={{ background: accent }} aria-hidden="true" />
            <span className="truncate text-xs font-semibold text-white">{name}</span>
          </div>
          <ul className="space-y-1">
            {modules.map((group, index) => (
              <li
                key={group.name}
                className={`truncate rounded-md px-2 py-2 text-xs ${index === activeGroup ? 'bg-[var(--color-surface-2)] text-white' : 'text-[var(--color-subtle)]'}`}
              >
                {group.name}
              </li>
            ))}
          </ul>
        </aside>
        <div className="@container min-w-0 p-3 sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <p className="truncate text-xs font-semibold text-white">{active.name}</p>
            <span className="h-5 w-16 rounded-md bg-[var(--color-surface-2)]" aria-hidden="true" />
          </div>
          <div className="mt-4 grid gap-3 @[22rem]:grid-cols-2">
            {active.items.map((item, index) => (
              <div key={item} className="rounded-lg bg-[var(--color-surface-2)] p-3">
                <div className="flex items-start gap-2">
                  <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: index === 0 ? accent : 'rgba(255,255,255,0.3)' }} aria-hidden="true" />
                  <span className="text-xs leading-snug text-[var(--color-muted)]">{item}</span>
                </div>
                <div className="mt-3 space-y-2" aria-hidden="true">
                  <span className="block h-1.5 w-11/12 rounded-full bg-white/[0.06]" />
                  <span className="block h-1.5 w-2/3 rounded-full bg-white/[0.06]" />
                </div>
              </div>
            ))}
          </div>
          <div className="mt-3 rounded-lg bg-[var(--color-surface-2)] p-3" aria-hidden="true">
            <div className="flex items-end gap-2">
              {[0.45, 0.7, 0.55, 0.85, 0.6, 0.75, 0.5, 0.9].map((h, i) => (
                <span key={i} className="flex-1 rounded-sm" style={{ height: `${h * 3.5}rem`, background: accent, opacity: 0.35 }} />
              ))}
            </div>
          </div>
        </div>
      </div>
      <figcaption className="sr-only">Illustrative layout of the {name} modules. Not real data.</figcaption>
    </figure>
  )
}
