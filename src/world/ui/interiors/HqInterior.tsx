import { company, deliveryPhases, principles, technologyStack } from '../../../data/company'
import { industries } from '../../../data/industries'
import { products } from '../../../data/products'
import { Action, Actions, Room, Rooms, Tile } from './InteriorKit'

export default function HqInterior() {
  return (
    <Rooms>
      <Room label="Lobby" title="We build software that solves operational problems, across industries.">
        <p className="text-base text-[var(--color-muted)]">
          {company.name} works with businesses that want clarity, automation, and systems that scale, instead of scattered manual processes. Our portfolio
          spans {products.length} industry products, and we build custom systems where no product fits.
        </p>
        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          <Tile title="Mission" text="Bring operational clarity, automation, and scalable systems to businesses that have outgrown manual processes." />
          <Tile title="Vision" text="A portfolio of modular business platforms, each grounded in how its industry actually operates." />
        </div>
      </Room>

      <Room label="Principles hall" title="What we will not compromise on.">
        <ul className="grid gap-3 sm:grid-cols-2">
          {principles.map((principle) => (
            <li key={principle.title}>
              <Tile title={principle.title} text={principle.text} />
            </li>
          ))}
        </ul>
      </Room>

      <Room label="Delivery floor" title="How a project moves from workflow to working software.">
        <ol className="grid gap-3">
          {deliveryPhases.map((phase, index) => (
            <li key={phase.id} className="grid grid-cols-[2rem_1fr] gap-3 rounded-2xl bg-white/[0.04] p-6">
              <span className="mono text-sm text-[#2ec4b0]">0{index + 1}</span>
              <div>
                <p className="font-semibold text-white">{phase.title}</p>
                <p className="mt-2 text-sm text-[var(--color-muted)]">{phase.text}</p>
              </div>
            </li>
          ))}
        </ol>
      </Room>

      <Room label="Engineering desk" title="Our standard stack.">
        <ul className="flex flex-wrap gap-2">
          {technologyStack.map((item) => (
            <li key={item.name} className="rounded bg-white/[0.06] px-2 py-1 text-sm text-white">
              {item.name} <span className="text-[var(--color-subtle)]">· {item.layer}</span>
            </li>
          ))}
        </ul>
        <p className="mt-6 text-sm text-[var(--color-muted)]">Sectors we serve: {industries.map((industry) => industry.name).join(', ')}.</p>
      </Room>

      <Room label="Next">
        <Actions>
          <Action href="/?at=comms" tone="primary">
            Discuss your project
          </Action>
          <Action href="/about">Read the full company page</Action>
        </Actions>
      </Room>
    </Rooms>
  )
}
