<?php

namespace App\Enums;

/**
 * Kinds of product collections besides categories. Premium flower shops keep them apart in the menu:
 * "what is it for" (occasions) and "who is it for" (recipients). Each has its own storefront section.
 */
enum TagType: string
{
    case Occasion = 'occasion';
    case Recipient = 'recipient';

    /** The storefront path segment: /az/occasion/ad-gunu, /ru/for/mame. */
    public function section(): string
    {
        return match ($this) {
            self::Occasion => 'occasion',
            self::Recipient => 'for',
        };
    }

    /** @return list<string> */
    public static function values(): array
    {
        return array_map(fn (self $type) => $type->value, self::cases());
    }
}
