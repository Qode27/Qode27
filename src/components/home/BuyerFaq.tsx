import { PiArrowRight, PiPlay } from 'react-icons/pi'
import { buyerFaqs } from '../../data/company'
import Button from '../ui/Button'
import FaqList from '../ui/FaqList'
import Reveal from '../ui/Reveal'

export default function BuyerFaq() {
  return (
    <section className="section rule-top" aria-labelledby="buyer-faq-heading">
      <div className="section-shell grid gap-12">
        <Reveal>
          <p className="eyebrow">Before you decide</p>
          <h2 id="buyer-faq-heading" className="display-md mt-6">
            The questions every buyer asks us.
          </h2>
          <p className="lede mt-6 max-w-md">Straight answers on how we work, what it costs to get started, and what happens after launch.</p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Button href="/contact">
              Discuss your project <PiArrowRight aria-hidden="true" />
            </Button>
            <Button href="/demo" variant="secondary">
              <PiPlay aria-hidden="true" /> Try a live demo
            </Button>
          </div>
        </Reveal>
        <FaqList items={[...buyerFaqs]} />
      </div>
    </section>
  )
}
