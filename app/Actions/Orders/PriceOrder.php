<?php

namespace App\Actions\Orders;

use App\Enums\Fulfilment;
use App\Enums\PartnerStatus;
use App\Enums\ProductType;
use App\Models\DeliverySlot;
use App\Models\DeliveryZone;
use App\Models\Order;
use App\Models\Partner;
use App\Models\Product;
use App\Support\DeliverySchedule;
use App\Support\Pricing;
use Carbon\CarbonImmutable;
use Illuminate\Validation\ValidationException;

/**
 * Works out an order before it is saved: each line priced by App\Support\Pricing for the delivery day, the zone
 * (chosen, or found from the map point), its price or free delivery from a sum, the window and its extra charge.
 * The storefront is held to the rules (visible products, an open window, the zone's minimum); staff taking an
 * order by phone may place it in any window that runs that day.
 *
 * A partner's order (`partner_id`, active partners only) is priced with its group's percent, takes the products
 * meant for partners (not those for the site only) and, placed by the partner, keeps a product's minimum and step.
 *
 * Errors come back under the request's own keys ("items.1.stems", "delivery_slot_id").
 */
class PriceOrder
{
    public function __construct(private Pricing $pricing, private DeliverySchedule $schedule) {}

    /**
     * @return array{
     *     lines: ?list<array<string, mixed>>, items_total: int, delivery_price: int, slot_price: int, discount: int, total: int,
     *     zone: ?DeliveryZone, slot: ?DeliverySlot, date: CarbonImmutable, partner: ?Partner, kept_delivery: bool
     * }
     *
     * `lines` is null when an order's lines are kept. A `preview` (the storefront's checkout working out its sums
     * while the customer fills it in) does not yet need the zone or the window and leaves the zone's minimum to
     * the caller: what is missing simply costs nothing so far.
     */
    public function handle(array $data, bool $staff, ?Order $order = null, bool $preview = false): array
    {
        // An order being changed keeps what was agreed for whatever is not sent anew: its lines when `items` is
        // left out, its zone, window and their prices when the delivery is the same.
        $keepLines = $order !== null && ! array_key_exists('items', $data);
        $keepDelivery = $order !== null && ! self::deliveryChanged($data, $order);

        $date = CarbonImmutable::parse($data['delivery_date'], config('app.shop_timezone'));
        $partner = $keepLines ? $order->partner : $this->partner($data);
        $lines = $keepLines ? null : $this->lines($data['items'], $date, $staff, $partner);
        $itemsTotal = $keepLines ? (int) $order->items_total : (int) collect($lines)->sum('total');

        $fulfilment = Fulfilment::from($data['fulfilment']);
        if ($keepDelivery) {
            $zone = $order->zone;
            $slot = $order->slot;
            $deliveryPrice = $keepLines || $zone === null ? (int) $order->delivery_price : $this->deliveryPrice($zone, $itemsTotal);
            $slotPrice = (int) $order->slot_price;
        } else {
            $zone = $fulfilment === Fulfilment::Delivery && ! ($preview && empty($data['delivery_zone_id']) && ! isset($data['lat'], $data['lng'])) ? $this->zone($data, $staff) : null;
            $slot = $preview && empty($data['delivery_slot_id']) ? null : $this->slot($data, $date, $zone, $staff, retail: ! $staff && $partner === null);
            if ($zone && ! $staff && ! $preview && $zone->min_order && $itemsTotal < $zone->min_order) {
                throw ValidationException::withMessages(['items' => __('admin.orders.min_order', ['sum' => number_format($zone->min_order / 100, 0, '.', ' ')])]);
            }
            $deliveryPrice = $zone ? $this->deliveryPrice($zone, $itemsTotal) : 0;
            $slotPrice = $fulfilment === Fulfilment::Delivery ? (int) $slot?->price : 0;
        }
        $discount = $staff ? min((int) ($data['discount'] ?? $order?->discount ?? 0), $itemsTotal) : 0;

        return [
            'lines' => $lines,
            'items_total' => $itemsTotal,
            'delivery_price' => $deliveryPrice,
            'slot_price' => $slotPrice,
            'discount' => $discount,
            'total' => $itemsTotal + $deliveryPrice + $slotPrice - $discount,
            'zone' => $zone,
            'slot' => $slot,
            'date' => $date,
            'partner' => $partner,
            'kept_delivery' => $keepDelivery,
        ];
    }

    /**
     * Whether the way, the day, the window or the zone differ from the order's. The same ones are not checked
     * again: a window since taken off that weekday or a zone since switched off stays on an order already placed.
     */
    public static function deliveryChanged(array $data, Order $order): bool
    {
        $fulfilment = $data['fulfilment'] ?? $order->fulfilment->value;
        if ($fulfilment !== $order->fulfilment->value
            || ($data['delivery_date'] ?? null) !== $order->delivery_date->toDateString()
            || (int) ($data['delivery_slot_id'] ?? 0) !== (int) $order->delivery_slot_id) {
            return true;
        }
        if ($fulfilment !== Fulfilment::Delivery->value) {
            return false;
        }
        if (! empty($data['delivery_zone_id'])) {
            return (int) $data['delivery_zone_id'] !== (int) $order->delivery_zone_id;
        }
        if (isset($data['lat'], $data['lng'])) {
            return round((float) $data['lat'], 6) !== round((float) $order->lat, 6) || round((float) $data['lng'], 6) !== round((float) $order->lng, 6);
        }

        // Neither sent: the order's zone (since removed) stays.
        return false;
    }

    private function deliveryPrice(DeliveryZone $zone, int $itemsTotal): int
    {
        return $zone->free_from && $itemsTotal >= $zone->free_from ? 0 : (int) $zone->price;
    }

    /** The partner the order is for: an active one; pending and blocked partners get no wholesale order. */
    private function partner(array $data): ?Partner
    {
        if (empty($data['partner_id'])) {
            return null;
        }
        $partner = Partner::query()->with(['priceGroup', 'owner'])->find($data['partner_id']);
        if ($partner?->status !== PartnerStatus::Active) {
            throw ValidationException::withMessages(['partner_id' => __('partners.not_active')]);
        }

        return $partner;
    }

    /** @return list<array<string, mixed>> */
    private function lines(array $items, CarbonImmutable $date, bool $staff, ?Partner $partner): array
    {
        $products = Product::query()
            ->whereKey(collect($items)->pluck('product_id'))
            ->when(! $staff, fn ($q) => $partner ? $q->forPartners() : $q->visible())
            ->with(['media', ...Pricing::RELATIONS])
            ->get()
            ->keyBy('id');
        $percent = $partner?->discountPercent();

        return collect($items)->values()->map(function (array $item, int $index) use ($products, $date, $staff, $partner, $percent) {
            /** @var Product|null $product */
            $product = $products->get($item['product_id']);
            if ($product === null || ! ($partner ? $product->audience->forPartners() : $product->audience->forRetail())) {
                throw ValidationException::withMessages(["items.{$index}.product_id" => __('admin.orders.product_unavailable')]);
            }
            $quantity = (int) ($item['quantity'] ?? 1);
            if ($partner && ! $staff) {
                $this->packing($product, $quantity, $index);
            }

            $choice = [];
            $details = null;
            $photo = $product->getFirstMedia('photos');
            if ($product->isMix()) {
                $choice = array_filter([
                    'flowers' => $this->mixFlowers($item['flowers'] ?? []),
                    'packaging_id' => $item['packaging_id'] ?? null,
                ], fn ($value) => $value !== null && $value !== []);
                if (empty($choice['flowers'])) {
                    throw ValidationException::withMessages(["items.{$index}.flowers" => __('validation.required', ['attribute' => __('admin.products.fields.flowers')])]);
                }
            } elseif ($product->isConstructor()) {
                $choice = array_filter([
                    'stems' => $item['stems'] ?? null,
                    'stem_option_id' => $item['stem_option_id'] ?? null,
                    'packaging_id' => $item['packaging_id'] ?? null,
                ], fn ($value) => $value !== null);
            }

            try {
                $quote = $this->pricing->quote($product, $choice, $date, $percent);
            } catch (ValidationException $e) {
                throw ValidationException::withMessages(collect($e->errors())->mapWithKeys(fn ($messages, $field) => ["items.{$index}.{$field}" => $messages])->all());
            }

            if ($product->isMix()) {
                [$choice, $details] = $this->mixLine($product, $quote, $staff, $index);
            } elseif ($product->isConstructor()) {
                $option = $this->pricing->option($product->stemOptions, $choice['stem_option_id'] ?? null, 'stem_option_id');
                // The site and partners get only a height on sale; staff may sell one that is off.
                if (! $staff && $option !== null && ! $option->is_active) {
                    throw ValidationException::withMessages(["items.{$index}.stem_option_id" => __('admin.products.stem_unavailable')]);
                }
                $packaging = $this->pricing->packaging($product->packagings, $choice['packaging_id'] ?? null);
                // Nor a wrapping taken off sale.
                if (! $staff && $packaging !== null && ! $packaging->is_active) {
                    throw ValidationException::withMessages(["items.{$index}.packaging_id" => __('admin.products.packaging_unavailable')]);
                }
                $choice = ['stems' => $quote['stems'], 'stem_option_id' => $option?->id, 'packaging_id' => $packaging?->id];
                $details = [
                    'stems' => $quote['stems'],
                    'stem_option' => $option?->names(),
                    'packaging' => $packaging?->getTranslations('name') ?: null,
                ];
            }

            return [
                'product_id' => $product->id,
                'type' => $product->type,
                'name' => $product->getTranslations('name'),
                'choice' => in_array($product->type, [ProductType::Constructor, ProductType::Mix], true) ? $choice : null,
                'details' => $details,
                'photo_url' => $photo?->getUrl('thumb'),
                'quantity' => $quantity,
                'base_price' => $quote['base'],
                'sale_percent' => $quote['sale_percent'],
                'discount_source' => $quote['discount_source'],
                'unit_price' => $quote['price'],
                'total' => $quote['price'] * $quantity,
                'position' => $index,
            ];
        })->all();
    }

    /**
     * The mixed bouquet's flowers as sent, the same flower at the same height put together (sent twice it is one
     * row with the stems added up).
     *
     * @return list<array{product_id: int, stem_option_id: ?int, stems: int}>
     */
    private function mixFlowers(array $rows): array
    {
        $merged = [];
        foreach ($rows as $row) {
            $key = ($row['product_id'] ?? '').':'.($row['stem_option_id'] ?? '');
            $merged[$key] ??= ['product_id' => (int) ($row['product_id'] ?? 0), 'stem_option_id' => isset($row['stem_option_id']) ? (int) $row['stem_option_id'] : null, 'stems' => 0];
            $merged[$key]['stems'] += (int) ($row['stems'] ?? 0);
        }

        return array_values($merged);
    }

    /**
     * The mixed bouquet's choice as the line keeps it and its snapshot. The site is held to the bouquet's rules:
     * flowers of its categories on sale, heights and the wrapping on sale, at most so many kinds; staff may go
     * beyond them, as with a flower by the stem.
     *
     * @return array{0: array<string, mixed>, 1: array<string, mixed>}
     */
    private function mixLine(Product $product, array $quote, bool $staff, int $index): array
    {
        if (! $staff) {
            $allowed = $product->mixFlowers()->pluck('id')->all();
            foreach ($quote['flowers'] as $i => $row) {
                if (! in_array($row['product']->id, $allowed, true)) {
                    throw ValidationException::withMessages(["items.{$index}.flowers.{$i}.product_id" => __('admin.orders.product_unavailable')]);
                }
                if ($row['option'] !== null && ! $row['option']->is_active) {
                    throw ValidationException::withMessages(["items.{$index}.flowers.{$i}.stem_option_id" => __('admin.products.stem_unavailable')]);
                }
            }
            $kinds = collect($quote['flowers'])->pluck('product.id')->unique()->count();
            if ($product->mix_kinds_max && $kinds > $product->mix_kinds_max) {
                throw ValidationException::withMessages(["items.{$index}.flowers" => __('admin.products.mix_kinds_max', ['max' => $product->mix_kinds_max])]);
            }
            if ($quote['packaging'] !== null && ! $quote['packaging']->is_active) {
                throw ValidationException::withMessages(["items.{$index}.packaging_id" => __('admin.products.packaging_unavailable')]);
            }
        }

        $choice = [
            'flowers' => collect($quote['flowers'])->map(fn (array $row) => [
                'product_id' => $row['product']->id, 'stem_option_id' => $row['option']?->id, 'stems' => $row['stems'],
            ])->all(),
            'packaging_id' => $quote['packaging']?->id,
        ];
        // What the florist puts together, as it was ordered: a flower renamed or removed since does not change it.
        $details = [
            'stems' => $quote['stems'],
            'flowers' => collect($quote['flowers'])->map(fn (array $row) => [
                'product_id' => $row['product']->id,
                'name' => $row['product']->getTranslations('name'),
                'stem_option' => $row['option']?->names(),
                'stems' => $row['stems'],
                'stem_price' => (int) $row['option']?->stem_price,
                'sale_percent' => $row['sale_percent'],
            ])->all(),
            'packaging' => $quote['packaging']?->getTranslations('name') ?: null,
        ];

        return [$choice, $details];
    }

    /** A partner orders a pack product from its minimum, in its steps (10, 15, 20… for a minimum 10, step 5). */
    private function packing(Product $product, int $quantity, int $index): void
    {
        $min = $product->partner_min_qty ?? 1;
        $step = $product->partner_qty_step ?? 1;
        if ($quantity < $min || ($quantity - $min) % $step !== 0) {
            throw ValidationException::withMessages(["items.{$index}.quantity" => __('partners.packing', ['min' => $min, 'step' => $step])]);
        }
    }

    private function zone(array $data, bool $staff): DeliveryZone
    {
        $zone = match (true) {
            isset($data['delivery_zone_id']) => DeliveryZone::query()->when(! $staff, fn ($q) => $q->where('is_active', true))->find($data['delivery_zone_id']),
            isset($data['lat'], $data['lng']) => DeliveryZone::at((float) $data['lat'], (float) $data['lng']),
            default => null,
        };

        return $zone ?? throw ValidationException::withMessages(['delivery_zone_id' => __('admin.delivery.zone_not_found')]);
    }

    /**
     * The window: required for delivery and for a customer's order from the site (a pickup without one could land
     * on a day off), optional for a pickup by staff or a partner; open for the storefront, merely running that day
     * for staff.
     */
    private function slot(array $data, CarbonImmutable $date, ?DeliveryZone $zone, bool $staff, bool $retail = false): ?DeliverySlot
    {
        if (empty($data['delivery_slot_id'])) {
            if ($zone !== null || $retail) {
                throw ValidationException::withMessages(['delivery_slot_id' => __('validation.required', ['attribute' => __('admin.orders.fields.delivery_slot_id')])]);
            }

            return null;
        }

        $day = $this->schedule->day($date, $zone);
        $window = collect($day['slots'])->firstWhere('id', (int) $data['delivery_slot_id']);
        $problem = match (true) {
            $window === null => 'not_that_day',
            $staff => null,
            ! $window['available'] => $window['reason'],
            default => null,
        };
        if ($problem !== null) {
            throw ValidationException::withMessages(['delivery_slot_id' => __("admin.orders.slot_{$problem}")]);
        }

        return DeliverySlot::find($data['delivery_slot_id']);
    }
}
