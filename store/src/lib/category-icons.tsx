// The shop's icon set, the same as the admin panel's web/src/lib/category-icons.tsx: keep the two in sync.
import {
  BadgeCheck, Baby, Balloon, Box, Camera, Clock, CreditCard, MapPin, Phone, ShieldCheck, Smile, ThumbsUp, Timer, Truck, Wallet, Cake, CakeSlice, CalendarHeart, Candy, Cherry, Church, Citrus, Clover, Cookie, Crown, Feather,
  Flower, Flower2, Gem, Gift, HandHeart, Heart, Leaf, LeafyGreen, Medal, MoonStar, PackageOpen, PartyPopper, Ribbon, Rose,
  ShoppingBasket, Shrub, Snowflake, Sparkles, Sprout, Star, Sun, TreeDeciduous, TreePine, Wheat, Wine, type LucideIcon,
} from "lucide-react";

/**
 * The storefront's line icons (categories, promises), by the name the API stores (App\Enums\CategoryIcon: keep them together).
 * Grouped as the picker shows them.
 */
export const CATEGORY_ICON_GROUPS: { key: "flowers" | "gifts" | "occasions" | "seasons" | "service"; icons: Record<string, LucideIcon> }[] = [
  {
    key: "flowers",
    icons: {
      flower: Flower, "flower-2": Flower2, rose: Rose, leaf: Leaf, "leafy-green": LeafyGreen, sprout: Sprout, shrub: Shrub,
      clover: Clover, "tree-deciduous": TreeDeciduous, "tree-pine": TreePine, wheat: Wheat, feather: Feather, cherry: Cherry, citrus: Citrus,
    },
  },
  {
    key: "gifts",
    icons: { gift: Gift, "package-open": PackageOpen, box: Box, "shopping-basket": ShoppingBasket, candy: Candy, cookie: Cookie, wine: Wine, gem: Gem, ribbon: Ribbon },
  },
  {
    key: "occasions",
    icons: {
      heart: Heart, "hand-heart": HandHeart, "calendar-heart": CalendarHeart, cake: Cake, "cake-slice": CakeSlice, baby: Baby,
      balloon: Balloon, "party-popper": PartyPopper, church: Church, crown: Crown, sparkles: Sparkles, star: Star, medal: Medal,
    },
  },
  { key: "seasons", icons: { sun: Sun, "moon-star": MoonStar, snowflake: Snowflake } },
  {
    key: "service",
    icons: {
      truck: Truck, camera: Camera, clock: Clock, timer: Timer, "shield-check": ShieldCheck, "badge-check": BadgeCheck,
      "thumbs-up": ThumbsUp, smile: Smile, phone: Phone, "map-pin": MapPin, "credit-card": CreditCard, wallet: Wallet,
    },
  },
];

const ALL: Record<string, LucideIcon> = Object.assign({}, ...CATEGORY_ICON_GROUPS.map((group) => group.icons));

export function CategoryIcon({ name, className }: { name: string | null | undefined; className?: string }) {
  const Icon = name ? ALL[name] : undefined;
  return Icon ? <Icon className={className} /> : null;
}
