<?php

namespace App\Enums;

/** Where received flowers come from: grown by the shop itself or bought from a supplier. */
enum StockSource: string
{
    case Own = 'own';
    case Purchase = 'purchase';

    /** @return list<string> */
    public static function values(): array
    {
        return array_map(fn (self $source) => $source->value, self::cases());
    }
}
