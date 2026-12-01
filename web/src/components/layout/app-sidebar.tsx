"use client";

import {
  BadgeCheck,
  Bell,
  ClipboardList,
  ContactRound,
  Flower2,
  FolderTree,
  Gift,
  Handshake,
  History,
  LayoutDashboard,
  type LucideIcon,
  Palette,
  CirclePlay,
  FileText,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Tags,
  Truck,
  Users,
  Wallet,
  Warehouse,
  ChartColumn,
} from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { usePathname } from "next/navigation";
import { BrandLogo, BrandMark, useBrandName } from "@/components/brand-mark";
import { NavUser } from "@/components/layout/nav-user";
import { Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupContent, SidebarGroupLabel, SidebarHeader, SidebarMenu, SidebarMenuButton, SidebarMenuItem } from "@/components/ui/sidebar";
import { useCan } from "@/hooks/use-can";
import type { Permission } from "@/lib/api/types";

type NavKey =
  | "dashboard"
  | "reports"
  | "users"
  | "roles"
  | "activity"
  | "products"
  | "packagings"
  | "flowerColors"
  | "delivery"
  | "categories"
  | "tags"
  | "attributes"
  | "settings"
  | "payments"
  | "orders"
  | "stock"
  | "partners"
  | "customers"
  | "messages"
  | "prices"
  | "stories"
  | "pages";

interface NavItem {
  href: string;
  key: NavKey;
  icon: LucideIcon;
  /** Shown only to people with this permission. */
  permission?: Permission;
}

/** New modules (catalog, orders, stock…) add their group here. */
const navGroups: { key: "overview" | "catalog" | "operations" | "access" | "setup"; items: NavItem[] }[] = [
  {
    key: "overview",
    // Home is for everyone: it greets the person and leads to what they may open; its figures need dashboard.view.
    items: [
      { href: "/", key: "dashboard", icon: LayoutDashboard },
      { href: "/reports", key: "reports", icon: ChartColumn, permission: "reports.view" },
    ],
  },
  {
    key: "operations",
    items: [
      { href: "/orders", key: "orders", icon: ClipboardList, permission: "orders.view" },
      { href: "/customers", key: "customers", icon: ContactRound, permission: "customers.view" },
      { href: "/partners", key: "partners", icon: Handshake, permission: "partners.view" },
      { href: "/stock", key: "stock", icon: Warehouse, permission: "stock.view" },
      { href: "/delivery", key: "delivery", icon: Truck, permission: "delivery.view" },
    ],
  },
  {
    key: "catalog",
    items: [
      { href: "/products", key: "products", icon: Flower2, permission: "products.view" },
      { href: "/prices", key: "prices", icon: BadgeCheck, permission: "products.view" },
      { href: "/categories", key: "categories", icon: FolderTree, permission: "categories.view" },
      { href: "/tags", key: "tags", icon: Tags, permission: "tags.view" },
      { href: "/attributes", key: "attributes", icon: SlidersHorizontal, permission: "attributes.view" },
      { href: "/packagings", key: "packagings", icon: Gift, permission: "products.view" },
      { href: "/flower-colors", key: "flowerColors", icon: Palette, permission: "products.view" },
      { href: "/stories", key: "stories", icon: CirclePlay, permission: "stories.manage" },
      { href: "/pages", key: "pages", icon: FileText, permission: "pages.manage" },
    ],
  },
  {
    key: "access",
    items: [
      { href: "/users", key: "users", icon: Users, permission: "users.view" },
      { href: "/roles", key: "roles", icon: ShieldCheck, permission: "roles.view" },
      { href: "/activity", key: "activity", icon: History, permission: "activity.view" },
    ],
  },
  {
    key: "setup",
    items: [
      { href: "/payment-methods", key: "payments", icon: Wallet, permission: "payments.view" },
      { href: "/messages", key: "messages", icon: Bell, permission: "messages.view" },
      { href: "/settings", key: "settings", icon: Settings, permission: "settings.manage" },
    ],
  },
];

export function AppSidebar(props: React.ComponentProps<typeof Sidebar>) {
  const t = useTranslations("nav");
  const pathname = usePathname();
  const can = useCan();
  const brandName = useBrandName();
  const visible = (item: NavItem) => !item.permission || can(item.permission);

  return (
    <Sidebar collapsible="icon" {...props}>
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" render={<Link href="/" />} tooltip={brandName} className="h-14 hover:bg-transparent active:bg-transparent">
              {/* The whole logo; folded to icons — the round mark. */}
              <BrandMark className="hidden size-8 group-data-[collapsible=icon]:block" />
              <BrandLogo className="max-w-full group-data-[collapsible=icon]:hidden" />
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        {navGroups.map((group) => {
          const items = group.items.filter(visible);
          if (items.length === 0) return null;

          return (
            <SidebarGroup key={group.key}>
              <SidebarGroupLabel>{t(`groups.${group.key}`)}</SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu>
                  {items.map(({ href, key, icon: Icon }) => (
                    <SidebarMenuItem key={href}>
                      <SidebarMenuButton isActive={href === "/" ? pathname === "/" : pathname.startsWith(href)} tooltip={t(`items.${key}`)} render={<Link href={href} />}>
                        <Icon />
                        <span>{t(`items.${key}`)}</span>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  ))}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          );
        })}
      </SidebarContent>
      <SidebarFooter>
        <NavUser />
      </SidebarFooter>
    </Sidebar>
  );
}
