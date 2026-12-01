<?php

namespace App\Http\Resources\V1;

use App\Enums\Locale;
use App\Enums\OrderStatus;
use App\Models\Order;
use App\Models\OrderItem;
use App\Models\Payment;
use Carbon\CarbonImmutable;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * An order for the panel: a board card and the list row read the same fields; the order page also gets the
 * payments and the team's note. `late`: the window has begun and it is not made yet (or has ended and it is not
 * delivered).
 *
 * @mixin Order
 */
class OrderResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'number' => $this->number,
            'status' => $this->status,
            'source' => $this->source,
            'locale' => $this->locale,
            // The customer's page of the order on the site, to send by hand; a partner's order has none.
            'status_url' => $this->partner_id || ! $this->public_token ? null : $this->statusUrl(Locale::tryFrom((string) $this->locale) ?? Locale::CONTENT_DEFAULT),
            'partner' => $this->partner_id ? ['id' => $this->partner_id, 'name' => $this->relationLoaded('partner') ? $this->partner?->name : null] : null,
            'customer' => ['id' => $this->customer_id, 'name' => $this->customer_name, 'phone' => $this->customer_phone],
            'recipient' => ['name' => $this->recipient_name, 'phone' => $this->recipient_phone],
            'fulfilment' => $this->fulfilment,
            'zone' => $this->delivery_zone_id || $this->zone_name ? ['id' => $this->delivery_zone_id, 'name' => $this->getTranslations('zone_name')] : null,
            'delivery_date' => $this->delivery_date->toDateString(),
            'slot' => $this->slot_from ? ['id' => $this->delivery_slot_id, 'from' => $this->slotFrom(), 'to' => $this->slotTo()] : null,
            'address' => $this->address,
            'address_note' => $this->address_note,
            'address_from_recipient' => $this->address_from_recipient,
            'lat' => $this->lat,
            'lng' => $this->lng,
            'card_text' => $this->card_text,
            'comment' => $this->comment,
            'send_photo' => $this->send_photo,
            // The made bouquet's photo (from Telegram or the panel), with its ready sizes.
            'bouquet_photo' => $this->whenLoaded('media', fn () => ($photo = $this->getFirstMedia('bouquet')) ? new MediaResource($photo) : null),
            'items' => $this->whenLoaded('items', fn () => $this->items->map(fn (OrderItem $item) => [
                'id' => $item->id,
                'product_id' => $item->product_id,
                'type' => $item->type,
                'name' => $item->getTranslations('name'),
                'choice' => $item->choice,
                'details' => $item->details,
                // The product's photo as it is now; the line's own (of the order's day) is gone once the photos are replaced.
                'photo_url' => ($item->relationLoaded('product') ? $item->product?->getFirstMedia('photos')?->getUrl('thumb') : null) ?? $item->photo_url,
                'quantity' => $item->quantity,
                'base_price' => $item->base_price,
                'sale_percent' => $item->sale_percent,
                'discount_source' => $item->discount_source,
                'unit_price' => $item->unit_price,
                'total' => $item->total,
            ])),
            'items_total' => $this->items_total,
            'delivery_price' => $this->delivery_price,
            'slot_price' => $this->slot_price,
            'discount' => $this->discount,
            'total' => $this->total,
            'payment_status' => $this->payment_status,
            'payment_method' => $this->whenLoaded('paymentMethod', fn () => $this->paymentMethod ? [
                'id' => $this->paymentMethod->id, 'name' => $this->paymentMethod->getTranslations('name'), 'gateway' => $this->paymentMethod->gateway,
            ] : null),
            'payments' => $this->whenLoaded('payments', fn () => $this->payments->map(fn (Payment $p) => [
                'id' => $p->id,
                'gateway' => $p->gateway,
                'amount' => $p->amount,
                'status' => $p->status,
                'reference' => $p->reference,
                'paid_at' => $p->paid_at,
                'received_by' => $p->relationLoaded('receiver') && $p->receiver ? ['id' => $p->receiver->id, 'name' => $p->receiver->name] : null,
                'created_at' => $p->created_at,
            ])),
            'florist' => $this->whenLoaded('florist', fn () => $this->florist ? ['id' => $this->florist->id, 'name' => $this->florist->name] : null),
            'courier' => $this->whenLoaded('courier', fn () => $this->courier ? ['id' => $this->courier->id, 'name' => $this->courier->name] : null),
            'staff_note' => $this->staff_note,
            'notify' => $this->notify,
            'cancel_reason' => $this->cancel_reason,
            'late' => $this->isLate(),
            // It took something off the stock: cancelling it asks whether to put that back or write it off.
            'has_stock' => $this->status->takesStock() && (bool) ($this->has_stock ?? $this->stockNeeds()->exists()),
            'status_changed_at' => $this->status_changed_at,
            'delivered_at' => $this->delivered_at,
            'due_on' => $this->due_on?->toDateString(),
            'overdue' => $this->isOverdue(),
            'created_at' => $this->created_at,
        ];
    }

    private function isLate(): bool
    {
        if (! $this->status->isOpen() || $this->slot_from === null) {
            return false;
        }
        $now = CarbonImmutable::now(config('app.shop_timezone'));
        $day = CarbonImmutable::parse($this->delivery_date->toDateString(), config('app.shop_timezone'));
        // Not made by the time the window opens, or made but not delivered by the time it closes.
        [$h, $m] = array_map('intval', explode(':', $this->status === OrderStatus::Ready ? ($this->slotTo() ?? $this->slotFrom()) : $this->slotFrom()));

        return $now->gt($day->setTime($h, $m));
    }
}
