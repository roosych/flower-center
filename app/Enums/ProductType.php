<?php

namespace App\Enums;

enum ProductType: string
{
    /** A ready bouquet (or box, basket) with a fixed price. */
    case Bouquet = 'bouquet';
    /** One kind of flower the customer puts together: colour, height, number of stems, wrapping. */
    case Constructor = 'constructor';
    /**
     * A mixed bouquet the customer puts together from flowers by the stem (several kinds, each its own height and
     * count) and a wrapping; priced as the sum of its flowers. One for the whole shop, for the site only.
     */
    case Mix = 'mix';
    /** Added to an order: chocolate, a toy, a card, a balloon, a vase. */
    case Addon = 'addon';

    /** How its article starts: BQ-0012, KN-0003, MX-0001, AD-0041. */
    public function skuPrefix(): string
    {
        return match ($this) {
            self::Bouquet => 'BQ',
            self::Constructor => 'KN',
            self::Mix => 'MX',
            self::Addon => 'AD',
        };
    }

    /** @return list<string> */
    public static function values(): array
    {
        return array_map(fn (self $type) => $type->value, self::cases());
    }
}
