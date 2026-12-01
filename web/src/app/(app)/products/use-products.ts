import {
    CherryIcon,
    FlowerIcon,
    GiftIcon,
    type LucideIcon,
    SparklesIcon,
} from "lucide-react";
import type { ProductType } from "@/lib/api/types";

export const PRODUCTS_KEY = ["products"] as const;

export const PRODUCT_TYPES: { type: ProductType; icon: LucideIcon }[] = [
    { type: "bouquet", icon: FlowerIcon },
    { type: "constructor", icon: CherryIcon },
    { type: "mix", icon: SparklesIcon },
    { type: "addon", icon: GiftIcon },
];
