import type { IconType } from 'react-icons'
import { PiCar, PiPill, PiPackage } from 'react-icons/pi'

/**
 * Products running on their own Qode27 subdomains. Links open the live app in a new tab.
 * Highlights describe only what each live demo visibly offers.
 */
export type LiveApp = {
  slug: 'pharma' | 'inventory' | 'auto'
  brand: string
  name: string
  url: string
  domain: string
  category: string
  description: string
  intro: string
  highlights: string[]
  screenshot: string
  cta: string
  icon: IconType
}

export const liveApps: LiveApp[] = [
  {
    slug: 'pharma',
    brand: 'Pharmacy store',
    name: 'Online pharmacy',
    url: 'https://pharma.qode27.com',
    domain: 'pharma.qode27.com',
    category: 'Healthcare · Ecommerce',
    description: 'An online store where customers browse and order from a pharmacy.',
    intro: 'A complete online pharmacy storefront: customers search, browse by category, and order medicines, with prescriptions checked before dispatch.',
    highlights: [
      'Search medicines by name, generic, or salt',
      'Shop by category: medicines, wellness, personal care, baby care, devices, and Ayurveda',
      'Upload a prescription at checkout; a pharmacist verifies it before dispatch',
      'Cart and customer login',
    ],
    screenshot: '/world/solutions/pharma-desktop.webp',
    cta: 'Explore Pharmacy store demo',
    icon: PiPill,
  },
  {
    slug: 'inventory',
    brand: 'Inventory',
    name: 'Pharmacy inventory',
    url: 'https://inventory.qode27.com',
    domain: 'inventory.qode27.com',
    category: 'Healthcare · Inventory',
    description: 'Inventory management built for pharmacies and medical stores.',
    intro: 'Stock, reordering, and expiry control for pharmacies and medical stores, with separate access for owners and counter staff.',
    highlights: [
      'Automatic reordering: low stock becomes a draft purchase order for the right distributor',
      'One tap WhatsApp orders: vendors confirm delivery from a private link',
      'Expiry under control: FEFO billing and near expiry alerts',
      'Roles for the owner and for counter staff handling billing and receiving',
    ],
    screenshot: '/world/solutions/inventory-desktop.webp',
    cta: 'Explore Inventory demo',
    icon: PiPackage,
  },
  {
    slug: 'auto',
    brand: 'Auto',
    name: 'Used car marketplace',
    url: 'https://auto.qode27.com',
    domain: 'auto.qode27.com',
    category: 'Automotive · Marketplace',
    description: 'A marketplace for buying and selling used cars.',
    intro: 'A website and lead manager for used car showrooms, shown here as a sample dealership: buyers browse stock, sellers list their cars, and the dealer manages leads.',
    highlights: [
      'Buy a car, park and sell, finance, and visit pages for a showroom',
      'Dealer view for managing the showroom and its leads',
      'English and Marathi language switch',
      'WhatsApp chat for buyers and sellers',
    ],
    screenshot: '/world/solutions/auto-desktop.webp',
    cta: 'Explore Auto demo',
    icon: PiCar,
  },
]

export const getLiveApp = (slug: string) => liveApps.find((app) => app.slug === slug)
