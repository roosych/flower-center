<?php

namespace App\Enums;

/** What kind of business a partner is. */
enum PartnerType: string
{
    case Shop = 'shop';
    case Wholesaler = 'wholesaler';
    case Florist = 'florist';
    case Hotel = 'hotel';
    case Events = 'events';
    case Other = 'other';

    /** @return list<string> */
    public static function values(): array
    {
        return array_map(fn (self $case) => $case->value, self::cases());
    }
}
