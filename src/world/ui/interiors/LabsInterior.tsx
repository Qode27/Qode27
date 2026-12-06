import { technologyStack } from '../../../data/company'
import { services } from '../../../data/services'
import { Action, Actions, Room, Rooms } from './InteriorKit'

export default function LabsInterior() {
  return (
    <Rooms>
      <Room label="Lab entrance" title="Where custom systems are designed and engineered.">
        <p className="text-base text-[var(--color-muted)]">
          When no product fits, the work starts here: workflow discovery, product design, and engineering through to cloud deployment. Each capability is
          practised on our own products first.
        </p>
      </Room>
      <Room label="Workbenches" title="Six disciplines.">
        <ul className="grid gap-3">
          {services.map((service) => (
            <li key={service.slug} className="rounded-2xl bg-white/[0.04] p-6">
              <div className="flex items-start gap-4">
                <service.icon aria-hidden="true" className="mt-1 h-5 w-5 shrink-0 text-[#2ec4b0]" />
                <div>
                  <p className="font-semibold text-white">{service.name}</p>
                  <p className="mt-1 text-sm text-[var(--color-muted)]">{service.outcome}</p>
                  <div className="mt-2">
                    <Action href={`/services/${service.slug}`}>Explore</Action>
                  </div>
                </div>
              </div>
            </li>
          ))}
        </ul>
      </Room>
      <Room label="Toolchain" title="What we build with.">
        <ul className="flex flex-wrap gap-2">
          {technologyStack.map((item) => (
            <li key={item.name} className="rounded bg-white/[0.06] px-2 py-1 text-sm text-white">
              {item.name}
            </li>
          ))}
        </ul>
      </Room>
      <Room label="Next">
        <Actions>
          <Action href="/?at=comms" tone="primary">
            Discuss your requirements
          </Action>
          <Action href="/services">All services</Action>
        </Actions>
      </Room>
    </Rooms>
  )
}
