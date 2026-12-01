<?php

namespace App\Enums;

/** What a stock item is: flowers (counted in stems), greenery, wrapping, goods sold as they are (toys, sweets), supplies. */
enum StockKind: string
{
    case Flower = 'flower';
    case Greenery = 'greenery';
    case Packaging = 'packaging';
    case Goods = 'goods';
    case Supply = 'supply';

    /** @return list<string> */
    public static function values(): array
    {
        return array_map(fn (self $kind) => $kind->value, self::cases());
    }
}
