<?php

namespace App\Enums;

/** Who a product is sold to: everyone, the site's customers only, or partners only (wholesale packs). */
enum ProductAudience: string
{
    case All = 'all';
    case Retail = 'retail';
    case Partners = 'partners';

    public function forRetail(): bool
    {
        return $this !== self::Partners;
    }

    public function forPartners(): bool
    {
        return $this !== self::Retail;
    }

    /** @return list<string> */
    public static function values(): array
    {
        return array_map(fn (self $case) => $case->value, self::cases());
    }
}
