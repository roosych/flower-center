<?php

namespace App\Support;

use App\Models\DeliveryClosure;
use App\Models\DeliverySlot;
use App\Models\DeliveryZone;
use App\Models\Order;
use Carbon\CarbonImmutable;
use Illuminate\Support\Collection;

/**
 * When the shop can deliver, in Baku time: the windows of a day, each open or not. A window closes when it starts
 * sooner than the zone's lead time from now (a bouquet must be made and driven), on days off, and on weekdays it
 * does not run, and when its daily limit of orders is reached.
 */
class DeliverySchedule
{
    public function now(): CarbonImmutable
    {
        return CarbonImmutable::now(config('app.shop_timezone'));
    }

    /**
     * @return array{date: string, closed: bool, reason: ?array, slots: list<array{id: int, from: string, to: string, price: int, capacity: ?int, booked: int, available: bool, reason: ?string}>}
     */
    public function day(CarbonImmutable $date, ?DeliveryZone $zone = null, ?CarbonImmutable $now = null): array
    {
        $now ??= $this->now();
        $date = $date->setTimezone(config('app.shop_timezone'))->startOfDay();
        $closure = DeliveryClosure::query()->whereDate('date', $date->toDateString())->first();
        $lead = $zone?->lead_minutes ?? 0;
        $booked = Order::query()->notCancelled()->whereDate('delivery_date', $date->toDateString())->whereNotNull('delivery_slot_id')
            ->selectRaw('delivery_slot_id, count(*) as aggregate')->groupBy('delivery_slot_id')->pluck('aggregate', 'delivery_slot_id');

        $slots = $this->slots()
            ->filter(fn (DeliverySlot $slot) => in_array($date->dayOfWeekIso, $slot->weekdays, true))
            ->map(function (DeliverySlot $slot) use ($date, $now, $lead, $closure, $booked) {
                [$hour, $minute] = array_map('intval', explode(':', $slot->from()));
                $start = $date->setTime($hour, $minute);
                $taken = (int) ($booked[$slot->id] ?? 0);
                $reason = match (true) {
                    $closure !== null => 'closed',
                    $start->subMinutes($lead)->lt($now) => 'too_late',
                    $slot->capacity !== null && $slot->capacity > 0 && $taken >= $slot->capacity => 'full',
                    default => null,
                };

                return [
                    'id' => $slot->id, 'from' => $slot->from(), 'to' => $slot->to(), 'price' => $slot->price,
                    'capacity' => $slot->capacity, 'booked' => $taken, 'available' => $reason === null, 'reason' => $reason,
                ];
            })
            ->values()
            ->all();

        return [
            'date' => $date->toDateString(),
            'closed' => $closure !== null,
            'reason' => $closure?->getTranslations('reason') ?: null,
            'slots' => $slots,
        ];
    }

    /** The next `$days` days from today, each with whether any window is still open. */
    public function days(?DeliveryZone $zone = null, int $days = 14, ?CarbonImmutable $now = null): array
    {
        $now ??= $this->now();

        return collect(range(0, $days - 1))
            ->map(fn (int $offset) => $this->day($now->startOfDay()->addDays($offset), $zone, $now))
            ->map(fn (array $day) => [
                'date' => $day['date'],
                'closed' => $day['closed'],
                'available' => collect($day['slots'])->contains('available', true),
            ])
            ->all();
    }

    /** @return Collection<int, DeliverySlot> */
    private function slots(): Collection
    {
        return once(fn () => DeliverySlot::query()->where('is_active', true)->orderBy('starts_at')->orderBy('ends_at')->get());
    }
}
