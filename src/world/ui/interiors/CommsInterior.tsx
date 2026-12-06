import { PiEnvelopeSimple, PiMapPin, PiPhone, PiWhatsappLogo } from 'react-icons/pi'
import InquiryForm from '../../../components/contact/InquiryForm'
import { company } from '../../../data/company'
import { buildWhatsAppHref } from '../../../lib/demo/mock'
import { Room, Rooms } from './InteriorKit'

const channels = [
  { icon: PiWhatsappLogo, label: 'WhatsApp', value: 'Message the team', href: buildWhatsAppHref('Hi Qode27, I found you through your website and would like to discuss a project.') },
  { icon: PiEnvelopeSimple, label: 'Email', value: company.email, href: company.emailHref },
  { icon: PiPhone, label: 'Phone', value: company.phoneDisplay, href: company.phoneHref },
  { icon: PiMapPin, label: 'Location', value: company.location, href: company.mapsHref },
]

export default function CommsInterior() {
  return (
    <Rooms>
      <Room label="Front desk" title="Talk to the team directly.">
        <ul className="grid gap-3 sm:grid-cols-2">
          {channels.map((channel) => {
            const external = channel.href.startsWith('http')
            return (
              <li key={channel.label}>
                <a
                  href={channel.href}
                  target={external ? '_blank' : undefined}
                  rel={external ? 'noopener noreferrer' : undefined}
                  className="flex items-center gap-4 rounded-2xl bg-white/[0.04] p-6 transition-colors duration-300 hover:bg-white/[0.08]"
                >
                  <channel.icon aria-hidden="true" className="h-6 w-6 shrink-0 text-[#2ec4b0]" />
                  <span className="min-w-0">
                    <span className="block text-xs text-[var(--color-subtle)]">{channel.label}</span>
                    <span className="block font-medium text-white [overflow-wrap:anywhere]">{channel.value}</span>
                  </span>
                </a>
              </li>
            )
          })}
        </ul>
      </Room>
      <Room label="Briefing room" title="Send your requirements.">
        <p className="mb-6 text-sm text-[var(--color-muted)]">Tell us how the operation works today and where it slows down. You can also use this form to book a product demo.</p>
        <InquiryForm source="world-communication-hub" submitLabel="Send inquiry" />
      </Room>
    </Rooms>
  )
}
