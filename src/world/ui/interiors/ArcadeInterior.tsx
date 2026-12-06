import { products, productHref } from '../../../data/products'
import { Action, Actions, Room, Rooms } from './InteriorKit'

const hosted = new Set(['healthcare-management', 'hrms'])

export default function ArcadeInterior() {
  const kiosks = products.filter((product) => !hosted.has(product.slug))
  return (
    <Rooms>
      <Room label="Arcade hall" title="Eight more industry platforms, one kiosk each.">
        <p className="text-base text-[var(--color-muted)]">Every product here runs as an interactive demo with sample data. Step up to a kiosk to try it.</p>
      </Room>
      <Room label="Kiosks">
        <ul className="grid gap-3 sm:grid-cols-2">
          {kiosks.map((product) => (
            <li key={product.slug} className="flex flex-col rounded-2xl bg-white/[0.04] p-6">
              <p className="mono text-xs tracking-wide text-[var(--color-subtle)]">{product.category}</p>
              <p className="mt-2 text-lg font-semibold text-white">{product.name}</p>
              <p className="mt-2 flex-1 text-sm text-[var(--color-muted)]">{product.cardDescription}</p>
              <div className="mt-4">
                <Actions>
                  {product.demoHref ? <Action href={product.demoHref}>Live demo</Action> : null}
                  <Action href={productHref(product.slug)}>Details</Action>
                </Actions>
              </div>
            </li>
          ))}
        </ul>
      </Room>
      <Room label="Next">
        <Actions>
          <Action href="/request-demo" tone="primary">
            Book a product demo
          </Action>
          <Action href="/products">All products</Action>
        </Actions>
      </Room>
    </Rooms>
  )
}
