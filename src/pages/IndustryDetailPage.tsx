import { Link, useParams } from 'react-router-dom'
import { PiArrowRight, PiArrowUpRight, PiPlay } from 'react-icons/pi'
import Button from '../components/ui/Button'
import CtaSection from '../components/ui/CtaSection'
import PageHero from '../components/ui/PageHero'
import Reveal from '../components/ui/Reveal'
import SectionIntro from '../components/ui/SectionIntro'
import Seo from '../components/ui/Seo'
import ProductInterface from '../components/visual/ProductInterface'
import WorkflowTrack from '../components/visual/WorkflowTrack'
import { getIndustryBySlug, industries } from '../data/industries'
import { getProductBySlug, productHref } from '../data/products'
import NotFoundPage from './NotFoundPage'

export default function IndustryDetailPage() {
  const { slug } = useParams()
  const industry = getIndustryBySlug(slug)
  if (!industry) return <NotFoundPage />

  const relatedProducts = industry.products.map((item) => getProductBySlug(item)).filter((item) => item !== undefined)
  const lead = relatedProducts[0]
  const otherIndustries = industries.filter((item) => item.slug !== industry.slug)

  return (
    <>
      <Seo title={industry.seoTitle} description={industry.seoDescription} canonicalPath={`/industries/${industry.slug}`} />
      <PageHero
        eyebrow={`Industries · ${industry.name}`}
        title={industry.heroTitle}
        text={industry.heroText}
        breadcrumbs={[{ label: 'Industries', href: '/industries' }, { label: industry.name }]}
        actions={
          <>
            <Button href={`/contact?interest=${encodeURIComponent(`${industry.name} software`)}`}>
              Discuss your project <PiArrowRight aria-hidden="true" />
            </Button>
            {lead ? (
              <Button href={productHref(lead.slug)} variant="secondary">
                Explore {lead.label}
              </Button>
            ) : null}
          </>
        }
        aside={lead ? <ProductInterface name={lead.label} accent={lead.accent} modules={lead.modules} /> : undefined}
      />

      <section className="section section-light">
        <div className="section-shell">
          <SectionIntro eyebrow="Industry challenges" title={`Where ${industry.name.toLowerCase()} operations lose time.`} />
          <ol className="mt-16 grid gap-4 md:grid-cols-2 md:[&>*:first-child]:col-span-2">
            {industry.challenges.map((challenge, index) => (
              <li key={challenge.title}>
                <Reveal delay={index * 0.05} className="paper-card h-full p-8">
                  <span className="mono text-sm text-[var(--color-ink-muted)]">0{index + 1}</span>
                  <h3 className="mt-8 font-display text-xl font-semibold tracking-tight">{challenge.title}</h3>
                  <p className="mt-3 text-[var(--color-ink-muted)]">{challenge.text}</p>
                </Reveal>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="section">
        <div className="section-shell">
          <SectionIntro eyebrow="Connected workflow" title="One record, carried through every stage." text="Each stage is captured where it happens, so the next person and the reporting layer see the same truth." />
          <div className="mt-16">
            <WorkflowTrack steps={industry.workflow} label={`${industry.name} workflow`} />
          </div>
        </div>
      </section>

      <section className="section section-raised rule-top">
        <div className="section-shell grid gap-16 lg:grid-cols-[0.8fr_1.2fr]">
          <Reveal>
            <p className="eyebrow">Our approach</p>
            <h2 className="display-md mt-6">How we structure the solution.</h2>
            <ol className="mt-10 space-y-6">
              {industry.approach.map((step, index) => (
                <li key={step} className="flex gap-4">
                  <span className="mono text-sm text-[var(--color-accent)]">0{index + 1}</span>
                  <p className="text-[var(--color-fg)]">{step}</p>
                </li>
              ))}
            </ol>
          </Reveal>
          <div>
            <p className="mono text-xs tracking-wide text-[var(--color-subtle)]">Relevant products</p>
            <ul className="mt-6 grid gap-4">
              {relatedProducts.map((product) => (
                <li key={product.slug}>
                  <Reveal className="surface p-6 sm:p-8">
                    <div className="flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">
                      <div>
                        <p className="mono text-xs tracking-wide" style={{ color: product.accent }}>
                          {product.category}
                        </p>
                        <h3 className="mt-2 text-xl font-semibold tracking-tight">{product.name}</h3>
                        <p className="mt-2 max-w-lg text-sm text-[var(--color-muted)]">{product.cardDescription}</p>
                      </div>
                    </div>
                    <div className="mt-6 flex flex-wrap gap-x-6 gap-y-3">
                      <Link to={productHref(product.slug)} className="link-arrow">
                        Product details <PiArrowUpRight aria-hidden="true" />
                      </Link>
                      {product.demoHref ? (
                        <Link to={product.demoHref} className="link-arrow text-[var(--color-muted)]">
                          <PiPlay aria-hidden="true" /> Interactive demo
                        </Link>
                      ) : null}
                    </div>
                  </Reveal>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <section className="section-tight rule-top">
        <div className="section-shell">
          <p className="eyebrow">Other industries</p>
          <ul className="mt-6 flex flex-wrap gap-2">
            {otherIndustries.map((item) => (
              <li key={item.slug}>
                <Link to={`/industries/${item.slug}`} className="chip hover:text-white">
                  {item.name}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <CtaSection eyebrow={industry.name} title="Bring us your workflow and bottlenecks." primary={{ label: 'Talk to our team', href: '/contact' }} />
    </>
  )
}
