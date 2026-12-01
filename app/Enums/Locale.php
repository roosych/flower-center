<?php

namespace App\Enums;

/**
 * The shop's languages. Content is written in Azerbaijani first (required to publish), Russian is optional
 * and falls back to Azerbaijani on the storefront. The admin panel interface defaults to Russian.
 */
enum Locale: string
{
    case Az = 'az';
    case Ru = 'ru';

    /** The language every piece of content must have. */
    public const CONTENT_DEFAULT = self::Az;

    /** The language of the admin panel interface when the person has not chosen one. */
    public const INTERFACE_DEFAULT = self::Ru;

    /** @return list<string> */
    public static function values(): array
    {
        return array_map(fn (self $locale) => $locale->value, self::cases());
    }
}
