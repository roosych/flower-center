<?php

namespace App\Support;

use App\Enums\Locale;

/**
 * Validation for a field written in both content languages, sent as {"az": "…", "ru": "…"}.
 * Azerbaijani is the shop's main language: required when the field is; Russian is optional
 * and falls back to Azerbaijani on the storefront.
 */
class Translations
{
    /** @return array<string, list<mixed>> */
    public static function rules(string $field, bool $required = false, int $max = 255, bool $sometimes = false): array
    {
        $base = $sometimes ? ['sometimes'] : [];

        return [
            $field => [...$base, $required ? 'required' : 'nullable', 'array:'.implode(',', Locale::values())],
            // On a partial update the field may be left out; sent, it must have its Azerbaijani text.
            "{$field}.".Locale::CONTENT_DEFAULT->value => [$required ? ($sometimes ? "required_with:{$field}" : 'required') : 'nullable', 'string', "max:{$max}"],
            ...collect(Locale::cases())
                ->reject(fn (Locale $locale) => $locale === Locale::CONTENT_DEFAULT)
                ->mapWithKeys(fn (Locale $locale) => ["{$field}.{$locale->value}" => ['nullable', 'string', "max:{$max}"]])
                ->all(),
        ];
    }

    /**
     * Empty translations dropped ({"az": "Güllər", "ru": ""} → {"az": "Güllər"}), so a missing Russian text
     * falls back to Azerbaijani instead of showing blank.
     *
     * @param  array<string, ?string>|null  $value
     * @return array<string, string>
     */
    public static function clean(?array $value): array
    {
        return collect($value ?? [])
            ->map(fn ($text) => is_string($text) ? trim($text) : null)
            ->filter(fn ($text) => $text !== null && $text !== '')
            ->all();
    }

    /** The text in a language, else in Azerbaijani. */
    public static function pick(?array $value, string $locale): ?string
    {
        return $value[$locale] ?? $value[Locale::CONTENT_DEFAULT->value] ?? null;
    }
}
