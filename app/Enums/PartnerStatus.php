<?php

namespace App\Enums;

/** A partner's standing: pending (applied by themselves, wholesale prices hidden until approved), active, blocked (cannot sign in). */
enum PartnerStatus: string
{
    case Pending = 'pending';
    case Active = 'active';
    case Blocked = 'blocked';

    /** @return list<string> */
    public static function values(): array
    {
        return array_map(fn (self $case) => $case->value, self::cases());
    }
}
