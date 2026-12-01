<?php

namespace App\Enums;

/** Why stock was written off. */
enum WriteOffReason: string
{
    case Wilted = 'wilted';
    case Damaged = 'damaged';
    case Used = 'used';
    case Other = 'other';

    /** @return list<string> */
    public static function values(): array
    {
        return array_map(fn (self $reason) => $reason->value, self::cases());
    }
}
