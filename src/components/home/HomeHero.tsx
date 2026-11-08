import { motion as Motion, useReducedMotion } from 'framer-motion'
import { Link } from 'react-router-dom'
import { PiArrowRight, PiPlay } from 'react-icons/pi'
import HeroVisual from '../three/HeroVisual'
import Button from '../ui/Button'
import { getProductBySlug, products } from '../../data/products'

const facts = [`${products.length} industry products`, 'Live interactive demos', 'Custom engineering']
const quickDemos = (['healthcare-management', 'inventory-management', 'crm-sales', 'hrms'] as const)
  .map((slug) => getProductBySlug(slug))
  .filter((product) => product?.demoHref)
  .map((product) => product!)

export default function HomeHero() {
  const reduce = useReducedMotion()
  const enter = (delay: number) =>
    reduce
      ? {}
      : {
          initial: { opacity: 0, y: 16 },
          animate: { opacity: 1, y: 0 },
          transition: { duration: 0.8, delay, ease: [0.22, 1, 0.36, 1] as const },
        }

  return (
    <section className="noise relative isolate overflow-hidden">

      <div className="shell-wide grid min-h-[100dvh] items-center gap-6 pb-16 pt-24 lg:grid-cols-[1.02fr_1fr] lg:gap-4 lg:pb-20 lg:pt-24">
        <div className="relative z-10 max-w-[44rem]">
          <Motion.p className="eyebrow" {...enter(0.05)}>
            Business software · SaaS · Custom systems
          </Motion.p>
          <Motion.h1 className="display-xl hero-heading mt-8" {...enter(0.12)}>
            Software engineered around how your business actually runs.
          </Motion.h1>
          <Motion.p className="lede mt-8 max-w-[36rem]" {...enter(0.22)}>
            Qode27 designs and builds SaaS platforms, web applications, and custom operational systems for healthcare, logistics, distribution,
            education, retail, and professional services.
          </Motion.p>
          <Motion.div className="mt-10 flex flex-col gap-3 sm:flex-row" {...enter(0.32)}>
            <Button href="/contact">
              Discuss your project <PiArrowRight aria-hidden="true" />
            </Button>
            <Button href="/services" variant="secondary">
              Explore our services
            </Button>
          </Motion.div>
          <Motion.div className="mt-12 border-t border-[var(--color-line)] pt-6" {...enter(0.42)}>
            <p className="text-sm text-[var(--color-muted)]">
              <span className="font-medium text-white">Try before you talk.</span> Open a live product — no sign up, sample data only:
            </p>
            <ul className="mt-4 flex flex-wrap gap-2">
              {quickDemos.map((product) => (
                <li key={product.slug}>
                  <Link to={product.demoHref!} className="chip transition-colors hover:border-[var(--color-accent)] hover:text-white">
                    <PiPlay aria-hidden="true" className="h-3 w-3" style={{ color: product.accent }} />
                    {product.label}
                  </Link>
                </li>
              ))}
              <li>
                <Link to="/demo" className="chip hover:text-white">
                  All {products.length} demos <PiArrowRight aria-hidden="true" className="h-3 w-3" />
                </Link>
              </li>
            </ul>
            <ul className="sr-only">
              {facts.map((fact) => (
                <li key={fact}>{fact}</li>
              ))}
            </ul>
          </Motion.div>
        </div>

        <Motion.div
          className="relative -mx-6 h-[22rem] sm:mx-0 sm:h-[30rem] lg:h-[min(46rem,82svh)]"
          initial={reduce ? false : { opacity: 0, scale: 0.94 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.8, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
        >
          <HeroVisual nodeCount={products.length} />
        </Motion.div>
      </div>
    </section>
  )
}
