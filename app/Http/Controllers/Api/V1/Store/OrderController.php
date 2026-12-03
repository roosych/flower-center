<?php

namespace App\Http\Controllers\Api\V1\Store;

use App\Actions\Orders\PriceOrder;
use App\Actions\Orders\SaveOrder;
use App\Enums\Fulfilment;
use App\Enums\OrderSource;
use App\Enums\PaymentStatus;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\Orders\CheckoutRequest;
use App\Http\Requests\Api\V1\Orders\OrderRules;
use App\Models\Order;
use App\Models\OrderItem;
use App\Models\Product;
use App\Support\Storefront;
use App\Support\Translations;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;

/**
 * The checkout: the order is placed with prices worked out here (never taken from the browser).
 * An online payment answers with the bank's page to send the customer to.
 */
class OrderController extends Controller
{
    /**
     * What the cart costs as the customer fills the checkout in: lines, delivery (and what it would cost when it
     * comes free), the window's charge, the total, and how much is still short of the zone's minimum and of free
     * delivery. Zone, window and day are optional here (the day: today in the shop).
     */
    public function quote(Request $request, PriceOrder $price): JsonResponse
    {
        $rules = OrderRules::rules(staff: false);
        $data = $request->validate([
            ...collect($rules)->only(['fulfilment', 'delivery_zone_id', 'lat', 'lng', 'delivery_slot_id'])->all(),
            'delivery_date' => ['sometimes', 'nullable', ...array_slice($rules['delivery_date'], 1)],
            ...collect($rules)->filter(fn ($rule, $key) => str_starts_with($key, 'items'))->all(),
        ]);
        $data['delivery_date'] ??= now(config('app.shop_timezone'))->toDateString();
        $locale = Storefront::locale($request->query('locale'))->value;
        $priced = $price->handle($data, staff: false, preview: true);
        $zone = $priced['zone'];
        $itemsTotal = $priced['items_total'];

        return response()->json(['data' => [
            'lines' => collect($priced['lines'])->map(fn (array $line) => [
                'product_id' => $line['product_id'],
                'name' => Translations::pick($line['name'], $locale),
                'quantity' => $line['quantity'],
                'base_price' => $line['base_price'],
                'sale_percent' => $line['sale_percent'],
                'unit_price' => $line['unit_price'],
                'total' => $line['total'],
            ])->all(),
            'items_total' => $itemsTotal,
            'delivery_price' => $priced['delivery_price'],
            'delivery_full_price' => $zone ? (int) $zone->price : 0,
            'slot_price' => $priced['slot_price'],
            'total' => $priced['total'],
            'zone' => $zone ? ['id' => $zone->id, 'name' => $zone->getTranslation('name', $locale), 'free_from' => $zone->free_from, 'min_order' => $zone->min_order] : null,
            'min_order_left' => $zone?->min_order ? max(0, $zone->min_order - $itemsTotal) : 0,
            'free_delivery_left' => $zone?->free_from && $zone->price ? max(0, $zone->free_from - $itemsTotal) : null,
        ]]);
    }

    /**
     * The customer's page of an order, found by its random key (`/{locale}/o/{token}`): where it is now, when and
     * where it goes, and what is in it. No prices (the customer paid them; the page may be passed on), no phones,
     * nothing the team wrote for itself. A partner's order has no such page.
     */
    public function show(Request $request, string $token): JsonResponse
    {
        $order = Order::query()->where('public_token', $token)->whereNull('partner_id')
            ->with(['items.product.media', 'paymentMethod', 'media'])->firstOrFail();
        $locale = Storefront::locale($request->query('locale'))->value;
        $delivery = $order->fulfilment === Fulfilment::Delivery;
        // The mixed bouquet has no photo of its own: its line shows its flowers' photos as a collage, as in the cart.
        $flowerIds = $order->items->flatMap(fn (OrderItem $item) => array_column($item->choice['flowers'] ?? [], 'product_id'))->unique();
        $flowers = $flowerIds->isEmpty() ? collect() : Product::withTrashed()->with('media')->whereKey($flowerIds)->get()->keyBy('id');

        return response()->json(['data' => [
            'number' => $order->number,
            'status' => $order->status->value,
            'fulfilment' => $order->fulfilment->value,
            'placed_at' => $order->created_at?->toIso8601String(),
            'delivery_date' => $order->delivery_date->toDateString(),
            'slot' => $order->slotFrom() ? ['from' => $order->slotFrom(), 'to' => $order->slotTo()] : null,
            'delivered_at' => $order->delivered_at?->toIso8601String(),
            'recipient_name' => $order->recipient_name,
            'address' => $delivery && ! $order->address_from_recipient ? $order->address : null,
            'address_from_recipient' => $delivery && $order->address_from_recipient,
            'card_text' => $order->card_text,
            // The made bouquet, photographed before it left: from the florist, once there is one.
            'bouquet_photo' => $order->getFirstMedia('bouquet')?->getUrl('large'),
            'items' => $order->items->map(fn (OrderItem $item) => [
                'name' => Translations::pick($item->getTranslations('name'), $locale),
                'details' => $item->describe($locale),
                'quantity' => $item->quantity,
                // The product's photo as it is now, else the one copied in when it was ordered.
                'photo' => $item->product?->getFirstMedia('photos')?->getUrl('thumb') ?? $item->photo_url,
                'flower_photos' => collect($item->choice['flowers'] ?? [])
                    ->map(fn (array $flower) => $flowers->get($flower['product_id'] ?? 0)?->getFirstMedia('photos')?->getUrl('thumb'))
                    ->filter()->unique()->take(4)->values()->all(),
            ])->all(),
            'payment' => [
                'method' => $order->paymentMethod ? Translations::pick($order->paymentMethod->getTranslations('name'), $locale) : null,
                'paid' => $order->payment_status === PaymentStatus::Paid,
            ],
        ]]);
    }

    /** How many orders one phone may place on the site: a form that sends messages to any number must not be a megaphone. */
    private const PER_PHONE = ['hour' => 3, 'day' => 5];

    public function store(CheckoutRequest $request, SaveOrder $save): JsonResponse
    {
        $this->holdPhone($request->validated('customer.phone'));
        $order = $save->handle(new Order, $request->validated(), staff: false);
        $payment = $order->payments->last();

        return response()->json(['data' => [
            'number' => $order->number,
            'total' => $order->total,
            'payment_status' => $order->payment_status,
            'payment_url' => $payment?->redirect_url,
            // The customer's page of the order, without the site's address: the storefront links to it itself.
            'path' => '/'.Storefront::locale($order->locale)->value.'/o/'.$order->public_token,
        ]], 201);
    }

    /**
     * Too many site orders from one phone lately: the order is refused (under the phone, so the customer sees why),
     * the confirmation goes to that phone, and fake orders would fill the delivery windows. Staff are not held.
     */
    private function holdPhone(string $phone): void
    {
        $count = fn (int $hours) => Order::query()->where('source', OrderSource::Site->value)->where('customer_phone', $phone)
            ->where('created_at', '>=', now()->subHours($hours))->count();

        if ($count(1) >= self::PER_PHONE['hour'] || $count(24) >= self::PER_PHONE['day']) {
            throw ValidationException::withMessages(['customer.phone' => __('admin.orders.too_many_from_phone')]);
        }
    }
}
