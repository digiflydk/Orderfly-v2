
'use client'

import * as React from 'react'
import { filterNavigation, type NavigationAccess } from '@/lib/access/navigation'
import Link from '@/components/superadmin/admin-link'
import Image from 'next/image'
import { usePathname } from 'next/navigation'
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from '@/components/ui/sidebar'
import { cn } from '@/lib/utils'
import type { PlatformBrandingSettings } from '@/types'
import { ReleaseVersion } from '@/components/common/release-version'
import {
  Home,
  ShoppingCart,
  Users,
  Building2,
  Package,
  MapPin,
  Tags,
  Gift,
  ShieldCheck,
  Percent,
  SquareStack,
  Layers,
  Utensils,
  MessageSquare,
  Trophy,
  BarChart3,
  CreditCard,
  Bookmark,
  Settings as SettingsIcon,
  LayoutTemplate,
  ChevronDown,
  Cookie,
  ScrollText,
  Gamepad2,
  TicketCheck,
  Stamp,
  ScanLine,
  Printer,
  QrCode,
  BookOpen,
  Mail,
} from 'lucide-react'
import { getSuperadminUserContext, type SuperadminUser } from '@/lib/auth/superadmin-context'
import { LogoutButton } from './logout-button'

type MenuIcon = React.ComponentType<{ className?: string }>

type Item = {
  label: string
  href?: string
  icon?: MenuIcon
  children?: Item[]
}

type Group = {
  key: string
  title: string
  items: Item[]
}

function isActive(pathname: string, href?: string) {
  if (!href) return false
  if (href === '/superadmin' || href === '/merchant' || href === '/superadmin/loyalty') return pathname === href;
  return pathname === href || pathname.startsWith(href + '/')
}

export function SuperAdminSidebarClient({
  brandingSettings,
  centralAdmin = false,
  access,
  merchantPortal = false,
}: {
  brandingSettings?: PlatformBrandingSettings
  centralAdmin?: boolean
  access?: NavigationAccess | null
  merchantPortal?: boolean
}) {
  const pathname = usePathname()
  const [user, setUser] = React.useState<SuperadminUser | null>(null);

  React.useEffect(() => {
    let active = true;
    getSuperadminUserContext().then(value => { if (active) setUser(value); }).catch(() => { if (active) setUser(null); });
    return () => { active = false; };
  }, []);

  const logoUrl =
    brandingSettings?.platformLogoUrl ||
    'https://i.postimg.cc/HxTMqLGV/Orderfly-Logo-white-F.png'

  const allGroups: Group[] = [
    { key: 'core', title: 'Dashboard', items: [
      { href: merchantPortal ? '/merchant' : '/superadmin', label: 'Dashboard', icon: Home },
      { href: '/superadmin/dashboard', label: 'Salgsoverblik', icon: BarChart3 },
    ] },
    {
      key: 'commerce',
      title: 'Commerce',
      items: [
        { href: merchantPortal ? '/merchant/orders' : '/superadmin/sales/orders', label: merchantPortal ? 'Ordreterminal' : 'Sales & Orders', icon: ShoppingCart },
        { href: '/merchant/payments', label: 'Betalingsmetoder', icon: CreditCard },
        { href: '/superadmin/customers', label: 'Customers', icon: Users },
      ],
    },
    {
      key: 'catalog',
      title: 'Catalog',
      items: [
        { href: '/superadmin/brands', label: 'Brands', icon: Building2 },
        { href: '/superadmin/products', label: 'Products', icon: Package },
        { href: '/superadmin/locations', label: 'Locations', icon: MapPin },
        { href: '/superadmin/categories', label: 'Categories', icon: SquareStack },
        { href: '/superadmin/food-categories', label: 'Food Categories', icon: Utensils },
        { href: '/superadmin/toppings', label: 'Tilvalg', icon: Layers },
        { href: '/superadmin/allergens', label: 'Allergens', icon: ShieldCheck },
      ],
    },
    {
      key: 'promotions',
      title: 'Promotions',
      items: [
        { href: '/superadmin/discounts', label: 'Discounts', icon: Tags },
        { href: '/superadmin/combos', label: 'Combos', icon: Gift },
        { href: '/superadmin/upsells', label: 'Upsells', icon: Bookmark },
        { href: '/superadmin/marketing', label: 'Newsletter & Omnisend', icon: Bookmark },
        { href: '/superadmin/games', label: 'Games', icon: Gamepad2 },
        { href: '/superadmin/qr-codes', label: 'QR-koder', icon: QrCode },
        { href: '/superadmin/menu-cards', label: 'QR-menukort', icon: BookOpen },
        { href: '/merchant/redeem', label: 'Indløs kode', icon: TicketCheck },
        { href: '/superadmin/standard-discounts', label: 'Standard Discounts', icon: Percent },
      ],
    },
    {
      key: 'loyalty',
      title: 'Loyalitet',
      items: [
        { href: '/superadmin/loyalty', label: 'Oversigt', icon: BarChart3 },
        { href: '/superadmin/loyalty/stamp-card', label: 'Stempelkort', icon: Stamp },
        { href: '/superadmin/loyalty/club', label: 'Club & nyhedsbrev', icon: Mail },
        { href: '/superadmin/loyalty/discount-card', label: 'Rabatkort', icon: Percent },
        { href: '/superadmin/loyalty/gift-cards', label: 'Gavekort', icon: Gift },
        { href: '/superadmin/loyalty/score', label: 'Kundescore', icon: Trophy },
        { href: '/merchant/stamp-card', label: 'Kassevisning', icon: ScanLine },
        { href: merchantPortal ? '/merchant/delivery' : '/superadmin/delivery', label: 'Levering', icon: MapPin },
      ],
    },
    {
      key: 'quality',
      title: 'Quality',
      items: [
        { 
          label: 'Feedback', 
          icon: MessageSquare,
          children: [
            { href: '/superadmin/feedback', label: 'Inbox'},
            { href: '/superadmin/feedback/report', label: 'Kvalitetsrapport'},
            { href: '/superadmin/feedback/dully', label: 'Dully'},
            { href: '/superadmin/feedback/questions', label: 'Questions'},
            { href: '/superadmin/feedback/settings', label: 'Settings'},
          ]
        },
      ],
    },
    { key: 'insights', title: 'Insights', items: [
      { 
        label: 'Analytics', 
        icon: BarChart3,
        children: [
          { href: '/superadmin/analytics/cust-funnel', label: 'Customer Funnel'},
          { href: '/superadmin/analytics/cookies', label: 'Cookie Consents'},
        ]
      },
    ]},
    {
      key: 'people',
      title: 'People & Access',
      items: [
        { href: '/superadmin/roles', label: 'Roles', icon: ShieldCheck },
        { href: '/superadmin/users', label: 'Users', icon: Users },
      ],
    },
    {
      key: 'brand_website',
      title: 'Brand Website',
      items: [
        { href: '/superadmin/brands/websites', label: 'Takeaway webshops', icon: LayoutTemplate },
      ]
    },
    {
      key: 'system',
      title: 'System',
      items: [
        { href: '/superadmin/printers', label: 'Printere', icon: Printer },
        { href: '/superadmin/print-log', label: 'Print log', icon: ScrollText },
        { href: '/superadmin/receipts', label: 'Kvitteringer', icon: ScrollText },
        { href: '/superadmin/settings/cookie-texts', label: 'Cookies', icon: Cookie },
        { href: '/superadmin/settings/stamp-card-texts', label: 'Stempelkort-tekster', icon: ScrollText },
        { href: '/superadmin/settings', label: 'Settings', icon: SettingsIcon },
      ],
    },
  ]

  const candidateGroups: Group[] = (centralAdmin ? allGroups.filter(g => g.key !== 'people') : allGroups)
    .filter(g => !merchantPortal || !['people','system','platform'].includes(g.key))
    // Merchant administration stays in /superadmin; retain the scoped delivery and counter views.
    .map(g => ({...g, items:g.items.filter(i => (!['/merchant/redeem','/merchant/payments'].includes(i.href || '') || merchantPortal)
      && (!merchantPortal || g.key !== 'loyalty' || ['/merchant/stamp-card', '/merchant/delivery'].includes(i.href || '')))}));

  const groups: Group[] = candidateGroups.map(group => ({...group, items: filterNavigation(group.items, access)})).filter(group => group.items.length > 0);

  // Start compact even on deep links; opening a group is an explicit user choice.
  const [open, setOpen] = React.useState<Record<string, boolean>>({ core: true });

  function toggle(key: string) {
    setOpen((s) => ({ ...s, [key]: !s[key] }))
  }

  return (
    <Sidebar collapsible="icon" className="border-r">
      <SidebarContent className="bg-[#142634] text-white">
        <div data-sidebar="brand" className="min-h-24 shrink-0 mb-2 border-b border-white/10 px-3 py-5 group-data-[collapsible=icon]:px-2">
          <div className="flex h-full items-center">
            <Image
              src={logoUrl}
              alt="OrderFly Logo"
              width={132}
              height={36}
              priority
              style={{ width: '85%', height: 'auto' }}
              className="object-contain object-left"
            />
          </div>
        </div>

        {groups.map((group) => {
          const isOpen = !!open[group.key]
          return (
            <SidebarGroup key={group.key}>
              <button
                type="button"
                onClick={() => toggle(group.key)}
                aria-expanded={isOpen}
                className="flex w-full items-center justify-between px-3 pb-2 text-[11px] font-semibold uppercase tracking-wide text-slate-300 hover:text-white group-data-[collapsible=icon]:hidden"
              >
                <span>{group.title}</span>
                <ChevronDown className={cn('h-4 w-4 transition-transform', isOpen ? 'rotate-180' : '')} />
              </button>

              <SidebarGroupContent className={cn(isOpen ? 'block' : 'hidden group-data-[collapsible=icon]:block')}>
                <SidebarMenu>
                  {group.items.map((item) => {
                    const hasChildren = (item.children ?? []).length > 0

                    if (!hasChildren) {
                      const active = isActive(pathname, item.href)
                      const Icon = item.icon ?? LayoutTemplate
                      return (
                        <SidebarMenuItem key={item.label}>
                          <SidebarMenuButton asChild>
                            <Link
                              href={item.href ?? '#'}
                              className={cn(
                                'flex items-center gap-2.5 rounded-md px-3 py-2 text-sm',
                                active ? 'border-l-2 border-cyan-300 bg-[#1f495e] text-white' : 'text-slate-200 hover:bg-[#213849] hover:text-white'
                              )}
                            >
                              <Icon className={cn('h-5 w-5 shrink-0', active ? 'text-cyan-200' : 'text-slate-300')} />
                              <span className="group-data-[collapsible=icon]:hidden">{item.label}</span>
                            </Link>
                          </SidebarMenuButton>
                        </SidebarMenuItem>
                      )
                    }

                    const key = `${group.key}:${item.label}`
                    const parentOpen = !!open[key]
                    const ParentIcon = item.icon ?? LayoutTemplate

                    return (
                      <React.Fragment key={`${item.label}-group`}>
                        <SidebarMenuItem>
                          <button
                            type="button"
                            onClick={() => toggle(key)}
                            aria-expanded={parentOpen}
                            className="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-sm text-slate-200 hover:bg-[#213849] hover:text-white group-data-[collapsible=icon]:hidden"
                          >
                            <ParentIcon className="h-5 w-5 shrink-0 text-slate-300" />
                            <span>{item.label}</span>
                            <ChevronDown
                              className={cn('ml-auto h-4 w-4 transition-transform', parentOpen ? 'rotate-180' : '')}
                            />
                          </button>
                        </SidebarMenuItem>

                        {parentOpen && (
                          <SidebarMenu key={`${item.label}-children`} className="ml-6 space-y-1 group-data-[collapsible=icon]:hidden">
                            {(item.children ?? []).map((child) => {
                              const activeChild = isActive(pathname, child.href)
                              const CIcon = child.icon ?? LayoutTemplate
                              return (
                                <SidebarMenuItem key={child.href ?? child.label}>
                                  <SidebarMenuButton asChild>
                                    <Link
                                      href={child.href ?? '#'}
                                      className={cn(
                                        'flex items-center gap-2.5 rounded-md px-3 py-2 text-sm',
                                        activeChild ? 'border-l-2 border-cyan-300 bg-[#1f495e] text-white' : 'text-slate-200 hover:bg-[#213849] hover:text-white'
                                      )}
                                    >
                                      <CIcon className={cn('h-5 w-5 shrink-0', activeChild ? 'text-cyan-200' : 'text-slate-300')} />
                                      <span>{child.label}</span>
                                    </Link>
                                  </SidebarMenuButton>
                                </SidebarMenuItem>
                              )
                            })}
                          </SidebarMenu>
                        )}
                      </React.Fragment>
                    )
                  })}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          )
        })}
      </SidebarContent>
      <SidebarFooter className="border-t border-white/20 bg-[#142634] p-3 group-data-[collapsible=icon]:p-1">
        {access && <LogoutButton inSidebar />}
        <ReleaseVersion className="text-white/60" />
      </SidebarFooter>
    </Sidebar>
  )
}
