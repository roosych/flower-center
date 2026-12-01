<?php

namespace App\Enums;

/** A partner's person: the owner, or staff of theirs (planned, not built yet). */
enum PartnerRole: string
{
    case Owner = 'owner';
    case Staff = 'staff';

    /** @return list<string> */
    public static function values(): array
    {
        return array_map(fn (self $case) => $case->value, self::cases());
    }
}
