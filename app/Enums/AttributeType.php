<?php

namespace App\Enums;

/** How a product characteristic is chosen and filtered. */
enum AttributeType: string
{
    /** One value from the list (e.g. "Style"). */
    case Select = 'select';
    /** Several values from the list (e.g. "Flowers in the bouquet"). */
    case Multiselect = 'multiselect';
    /** A number with a unit (e.g. "Height, cm"); filtered by a range, no list. */
    case Number = 'number';

    public function hasValues(): bool
    {
        return $this !== self::Number;
    }

    /** @return list<string> */
    public static function values(): array
    {
        return array_map(fn (self $type) => $type->value, self::cases());
    }
}
