import type { IconType } from 'react-icons'
import { PiCar, PiPill, PiPackage } from 'react-icons/pi'

/** Products running on their own Qode27 subdomains. Links open the live app in a new tab. */
export type LiveApp = {
  name: string
  url: string
  domain: string
  category: string
  description: string
  icon: IconType
}

export const liveApps: LiveApp[] = [
  {
    name: 'Online pharmacy store',
    url: 'https://pharma.qode27.com',
    domain: 'pharma.qode27.com',
    category: 'Healthcare · Ecommerce',
    description: 'An online store where customers browse and order from a pharmacy.',
    icon: PiPill,
  },
  {
    name: 'Pharmacy inventory',
    url: 'https://inventory.qode27.com',
    domain: 'inventory.qode27.com',
    category: 'Healthcare · Inventory',
    description: 'Inventory management built for pharmacies and medical stores.',
    icon: PiPackage,
  },
  {
    name: 'Used car marketplace',
    url: 'https://auto.qode27.com',
    domain: 'auto.qode27.com',
    category: 'Automotive · Marketplace',
    description: 'A marketplace for buying and selling used cars.',
    icon: PiCar,
  },
]
