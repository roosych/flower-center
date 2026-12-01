<?php

namespace App\Actions\Reports;

use Carbon\CarbonImmutable;

/**
 * How a report reads in a spreadsheet, in the language of the request: manat with a decimal comma and no thousands
 * separator (Excel in ru/az takes "49,90" as a number), days as dd.mm.yyyy, a translated name in this language or az.
 */
final readonly class ReportText
{
    public function __construct(private string $locale) {}

    public function money(int $qepik): string
    {
        return number_format($qepik / 100, 2, ',', '');
    }

    public function date(string $day): string
    {
        return CarbonImmutable::parse($day)->format('d.m.Y');
    }

    /** @param array<string, string>|string|null $name */
    public function name(array|string|null $name): string
    {
        if (! is_array($name)) {
            return $name ?? '—';
        }

        return $name[$this->locale] ?? $name['az'] ?? (reset($name) ?: '—');
    }
}
