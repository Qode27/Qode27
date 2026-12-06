import { useState } from 'react'
import { PiCheck, PiUser } from 'react-icons/pi'
import ProductInterface from '../../../components/visual/ProductInterface'
import { getProductBySlug, productHref } from '../../../data/products'
import { Action, Actions, Room, Rooms } from './InteriorKit'

/** Interior for a single product building (HMS, HRMS). Content comes straight from the product data. */
export default function ProductInterior({ slug }: { slug: string }) {
  const product = getProductBySlug(slug)
  const [group, setGroup] = useState(0)
  if (!product) return null
  const demoRequest = `/request-demo?interest=${encodeURIComponent(product.name)}`

  return (
    <Rooms>
      <Room label="Reception" title={product.heroTitle}>
        <p className="text-base text-[var(--color-muted)]">{product.heroDescription}</p>
        <div className="mt-6">
          <Actions>
            {product.demoHref ? (
              <Action href={product.demoHref} tone="primary">
                Open the live demo
              </Action>
            ) : null}
            <Action href={demoRequest}>Book a guided demo</Action>
          </Actions>
        </div>
      </Room>

      <Room label="Product floor" title="Modules, as they appear in the product.">
        <div role="tablist" aria-label={`${product.label} module groups`} className="flex flex-wrap gap-2">
          {product.modules.map((item, index) => (
            <button
              key={item.name}
              role="tab"
              type="button"
              aria-selected={group === index}
              onClick={() => setGroup(index)}
              className={`rounded-lg px-3 py-2 text-sm font-medium transition-colors duration-300 ${group === index ? 'bg-[#2ec4b0] text-black' : 'bg-white/[0.06] text-white/80 hover:text-white'}`}
            >
              {item.name}
            </button>
          ))}
        </div>
        <ProductInterface name={product.label} accent="#2ec4b0" modules={product.modules} activeGroup={group} className="mt-6" />
        <p className="mt-3 text-xs text-[var(--color-subtle)]">Illustrative layout of the real module structure. Open the live demo for the working product.</p>
      </Room>

      <Room label="Capabilities" title="What the system covers.">
        <ul className="grid gap-2 sm:grid-cols-2">
          {product.features.map((feature) => (
            <li key={feature} className="flex items-start gap-3 rounded-xl bg-white/[0.04] p-4 text-white">
              <PiCheck aria-hidden="true" className="mt-1 shrink-0 text-[#2ec4b0]" /> {feature}
            </li>
          ))}
        </ul>
      </Room>

      <Room label="Who works here" title="Built for each role on the team.">
        <ul className="flex flex-wrap gap-2">
          {product.roles.map((role) => (
            <li key={role} className="inline-flex items-center gap-2 rounded-lg bg-white/[0.06] px-3 py-2 text-sm text-white">
              <PiUser aria-hidden="true" className="text-[#d6b56a]" /> {role}
            </li>
          ))}
        </ul>
        <ul className="mt-6 grid gap-2">
          {product.benefits.map((benefit) => (
            <li key={benefit} className="text-sm text-[var(--color-muted)]">
              · {benefit}
            </li>
          ))}
        </ul>
      </Room>

      <Room label="Questions" title="Common questions.">
        <dl className="grid gap-6">
          {product.faqs.map((faq) => (
            <div key={faq.question}>
              <dt className="font-semibold text-white">{faq.question}</dt>
              <dd className="mt-2 text-sm text-[var(--color-muted)]">{faq.answer}</dd>
            </div>
          ))}
        </dl>
      </Room>

      <Room label="Next">
        <Actions>
          <Action href={demoRequest} tone="primary">
            Book a guided demo
          </Action>
          <Action href={productHref(product.slug)}>Full product page</Action>
        </Actions>
      </Room>
    </Rooms>
  )
}
