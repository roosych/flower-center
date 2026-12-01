<?php

namespace App\Support;

use Illuminate\Support\Str;
use voku\helper\ASCII;

/**
 * Latin slugs for both languages: "Qırmızı güllər" → "qirmizi-gullar", "Букет из роз" → "buket-iz-roz".
 * Each language is transliterated by its own rules (ASCII::to_ascii with the locale), so letters
 * like ə, ğ, ş or щ, ы come out the way people type them in search.
 */
class Slugger
{
    public static function make(string $text, string $locale): string
    {
        return Str::slug(self::source($text, $locale));
    }

    /**
     * The text in Latin letters by the language's rules, for spatie/laravel-sluggable's `generateSlugsFrom`
     * closure: the package then slugifies plain ASCII, whatever language it assumes.
     */
    public static function source(?string $text, string $locale): string
    {
        return ASCII::to_ascii((string) $text, $locale);
    }
}
