<?php

namespace App\Actions\Orders;

use App\Models\Order;
use App\Models\OrderItem;
use App\Support\SiteSettings;
use App\Support\Translations;

/**
 * The delivery note (qaimə) of an order, in one language, ready to print: the seller from the shop's settings
 * (requisites), the buyer (a partner's company, or the customer), the lines as they were sold, the totals and what
 * is still to be paid. Every word comes from here, so the page prints in either language whatever the panel speaks.
 */
class BuildInvoice
{
    public function __construct(private SiteSettings $settings) {}

    /** @return array<string, mixed> */
    public function handle(Order $order, string $locale): array
    {
        $order->loadMissing(['items.product', 'partner.owner', 'payments', 'paymentMethod']);
        $shop = $this->settings->group('shop');
        $partner = $order->partner;
        $label = fn (string $key, array $replace = []) => __("invoice.{$key}", $replace, $locale);
        $paid = $order->paidAmount();

        return [
            'locale' => $locale,
            'title' => $label('title', ['number' => $order->number]),
            'number' => $order->number,
            'date' => $order->delivery_date->toDateString(),
            'seller' => [
                'name' => $shop['legal_name'] ?: Translations::pick($shop['name'], $locale),
                'voen' => $shop['voen'],
                'address' => Translations::pick($shop['address'], $locale),
                'phone' => $shop['phone'],
                'bank' => $shop['bank'],
            ],
            'buyer' => $partner ? [
                'name' => $partner->name,
                'voen' => $partner->voen,
                'address' => $order->address ?: $partner->address,
                'phone' => $partner->owner?->phone ?? $order->customer_phone,
                'person' => $partner->owner?->name,
            ] : [
                'name' => $order->customer_name,
                'voen' => null,
                'address' => $order->address,
                'phone' => $order->customer_phone,
                'person' => null,
            ],
            'recipient' => $order->recipient_name && $order->recipient_name !== $order->customer_name
                ? ['name' => $order->recipient_name, 'phone' => $order->recipient_phone] : null,
            'lines' => $order->items->values()->map(fn (OrderItem $item, int $i) => [
                'n' => $i + 1,
                'name' => $item->getTranslation('name', $locale),
                'details' => $item->describe($locale),
                'sku' => $item->product?->sku,
                'quantity' => $item->quantity,
                'unit_price' => $item->unit_price,
                'total' => $item->total,
            ])->all(),
            'items_total' => $order->items_total,
            'discount' => $order->discount,
            'delivery' => $order->delivery_price + $order->slot_price,
            'total' => $order->total,
            'paid' => $paid,
            'due' => max(0, $order->total - $paid),
            'due_on' => $order->due_on?->toDateString(),
            'payment_method' => $order->paymentMethod ? Translations::pick($order->paymentMethod->getTranslations('name'), $locale) : null,
            'labels' => __('invoice', [], $locale),
        ];
    }
}
