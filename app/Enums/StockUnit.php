<?php

namespace App\Enums;

/** How a stock item is counted. Always whole numbers. */
enum StockUnit: string
{
    case Stem = 'stem';
    case Piece = 'piece';
    case Branch = 'branch';
    case Sheet = 'sheet';
    case Meter = 'meter';

    /** @return list<string> */
    public static function values(): array
    {
        return array_map(fn (self $unit) => $unit->value, self::cases());
    }
}
