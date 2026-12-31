"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { useSession } from "next-auth/react"
import { Menu } from "lucide-react"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { cn } from "@/lib/utils"
import { MOBILE_PRIMARY_HREFS, isActivePath, navItemsFor } from "@/lib/navigation"

const itemClass = "flex flex-col items-center justify-center gap-0.5 text-xs transition-colors"

export function BottomNav() {
  const pathname = usePathname()
  const { data: session } = useSession()
  const items = navItemsFor(session?.user?.role)
  const primary = MOBILE_PRIMARY_HREFS.flatMap((href) => items.filter((item) => item.href === href))
  const more = items.filter((item) => !MOBILE_PRIMARY_HREFS.includes(item.href))
  const moreActive = more.some((item) => isActivePath(pathname, item.href))

  return (
    <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-50 border-t bg-background">
      <div className="grid grid-cols-5 h-16">
        {primary.map((item) => {
          const isActive = isActivePath(pathname, item.href)
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(itemClass, isActive ? "text-primary" : "text-muted-foreground hover:text-foreground")}
            >
              <item.icon className={cn("h-5 w-5", isActive && "fill-primary/10")} />
              <span className="text-[10px] leading-none">{item.label}</span>
            </Link>
          )
        })}

        <DropdownMenu>
          <DropdownMenuTrigger
            className={cn(itemClass, moreActive ? "text-primary" : "text-muted-foreground")}
            aria-label="Mais menus"
          >
            <Menu className="h-5 w-5" />
            <span className="text-[10px] leading-none">Mais</span>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" side="top" className="w-60">
            {more.map((item) => (
              <DropdownMenuItem key={item.href} asChild>
                <Link
                  href={item.href}
                  className={cn("cursor-pointer py-3", isActivePath(pathname, item.href) && "text-primary")}
                >
                  <item.icon className="mr-3 h-5 w-5" />
                  {item.label}
                </Link>
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </nav>
  )
}
