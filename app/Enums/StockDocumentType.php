<?php

namespace App\Enums;

/** Receipt: came in (own harvest or bought). Write-off: wilted, broken, used up. Count: what was found replaces what was written. */
enum StockDocumentType: string
{
    case Receipt = 'receipt';
    case WriteOff = 'write_off';
    case Count = 'count';

    /** @return list<string> */
    public static function values(): array
    {
        return array_map(fn (self $type) => $type->value, self::cases());
    }
}
