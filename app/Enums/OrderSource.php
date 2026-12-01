<?php

namespace App\Enums;

/** Where an order came from: the site, or taken by staff from a call, Instagram, WhatsApp or in the shop. */
enum OrderSource: string
{
    case Site = 'site';
    case Phone = 'phone';
    case Instagram = 'instagram';
    case WhatsApp = 'whatsapp';
    case Shop = 'shop';

    /** @return list<string> */
    public static function values(): array
    {
        return array_map(fn (self $source) => $source->value, self::cases());
    }
}
