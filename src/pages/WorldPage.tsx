import Seo from '../components/ui/Seo'
import { company, SITE_URL } from '../data/company'
import WorldExperience from '../world/ui/WorldExperience'

const organizationJsonLd = {
  '@context': 'https://schema.org',
  '@type': 'Organization',
  name: 'Qode27',
  url: SITE_URL,
  logo: `${SITE_URL}/qode27-icon-cropped.png`,
  email: company.email,
  telephone: '+91-7022556960',
  address: { '@type': 'PostalAddress', addressLocality: 'Hyderabad', addressCountry: 'IN' },
}

export default function WorldPage() {
  return (
    <>
      <Seo
        title="Qode27 | Business Software, SaaS Platforms & Custom Software Development"
        description="Explore Qode27 as an interactive world: step inside our hospital management and HRMS products, engineering labs, live product gallery, and communication hub."
        canonicalPath="/"
        jsonLd={organizationJsonLd}
      />
      <WorldExperience />
    </>
  )
}
