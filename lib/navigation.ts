import {
  Car,
  FileText,
  LayoutDashboard,
  Lightbulb,
  Package,
  Scan,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Users,
  Wrench,
  type LucideIcon,
} from "lucide-react"

export interface NavItem {
  href: string
  label: string
  icon: LucideIcon
}

// Uma só lista para a barra lateral (computador) e para a barra inferior (telemóvel),
// para que nenhum menu exista só num dos lados.
export const NAV_ITEMS: NavItem[] = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/clientes", label: "Clientes", icon: Users },
  { href: "/veiculos", label: "Veículos", icon: Car },
  { href: "/stock", label: "Stock", icon: Package },
  { href: "/orcamentos", label: "Orçamentos", icon: FileText },
  { href: "/manutencoes", label: "Manutenções", icon: Wrench },
  { href: "/pedido-pecas", label: "Pedido de Peças", icon: ShoppingCart },
  { href: "/pecas-por-atribuir", label: "Peças por Atribuir", icon: Scan },
  { href: "/configuracoes", label: "Configurações", icon: Settings },
]

export const ADMIN_NAV_ITEMS: NavItem[] = [
  { href: "/utilizadores", label: "Utilizadores", icon: ShieldCheck },
  { href: "/sugestoes", label: "Sugestões", icon: Lightbulb },
]

// No telemóvel cabem quatro atalhos; o resto fica em "Mais".
export const MOBILE_PRIMARY_HREFS = ["/dashboard", "/manutencoes", "/veiculos", "/clientes"]

export function navItemsFor(role: string | undefined): NavItem[] {
  return role === "ADMIN" ? [...NAV_ITEMS, ...ADMIN_NAV_ITEMS] : NAV_ITEMS
}

export function isActivePath(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(href + "/")
}
