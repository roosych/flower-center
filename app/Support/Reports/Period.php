<?php

namespace App\Support\Reports;

use Carbon\CarbonImmutable;

/**
 * The days a report covers: shop days `from`..`to`, both included. Orders are counted by their delivery day (a date
 * column); money and stock by when it happened (timestamps in UTC), so those take the shop's midnights in UTC.
 */
final readonly class Period
{
    public CarbonImmutable $from;

    public CarbonImmutable $to;

    public function __construct(string $from, string $to)
    {
        $zone = config('app.shop_timezone');
        $this->from = CarbonImmutable::parse($from, $zone)->startOfDay();
        $this->to = CarbonImmutable::parse($to, $zone)->startOfDay();
    }

    public function fromDate(): string
    {
        return $this->from->toDateString();
    }

    public function toDate(): string
    {
        return $this->to->toDateString();
    }

    /** The first moment of the period in UTC, for timestamps. */
    public function startsAt(): string
    {
        return $this->from->utc()->toDateTimeString();
    }

    /** The first moment after the period in UTC (excluded). */
    public function endsAt(): string
    {
        return $this->to->addDay()->utc()->toDateTimeString();
    }

    /** @return list<string> every day of the period */
    public function days(): array
    {
        $days = [];
        for ($day = $this->from; $day <= $this->to; $day = $day->addDay()) {
            $days[] = $day->toDateString();
        }

        return $days;
    }

    /** SQL for the shop day of a UTC timestamp column. */
    public static function shopDaySql(string $column): string
    {
        $zone = config('app.shop_timezone');

        return "(({$column} at time zone 'UTC') at time zone '{$zone}')::date";
    }
}
