<?php

namespace App\Actions\Orders;

use App\Actions\Stock\SyncOrderStock;
use App\Enums\Fulfilment;
use App\Enums\MessageEvent;
use App\Enums\OrderSource;
use App\Enums\OrderStatus;
use App\Enums\PaymentStatus;
use App\Messaging\OrderMessages;
use App\Messaging\StaffAlerts;
use App\Models\Customer;
use App\Models\Order;
use App\Models\PaymentMethod;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Places or changes an order. Lines and money come from PriceOrder; the customer is found by phone (or added);
 * the payment for what is still owed is opened through the method's gateway (cash: waiting for the courier);
 * what it takes from the stock is worked out anew with its lines (reserved now, written off when it is made).
 * On a change the lines are re-priced only when they are sent changed, the delivery only when it changed: an edit
 * of a note keeps the agreed prices and is not held to today's catalogue. What the status lets change: guard().
 *
 * A wholesale order names its partner (`partner_id`, fixed once placed): the partner is the customer, reached at its
 * owner's phone unless another contact is given; no storefront customer is made for it.
 */
class SaveOrder
{
    public function __construct(private PriceOrder $price, private SyncOrderPayment $payment, private SyncOrderStock $stock, private OrderMessages $messages, private StaffAlerts $alerts) {}

    /** @param  bool  $staff  taken in the panel (any source, discount, notes) or placed on the storefront */
    public function handle(Order $order, array $data, bool $staff): Order
    {
        // Under the order's lock (an edit and a move on the board at once must not both take the flowers), and the
        // window's: two customers taking its last place at once would both get it.
        return DB::transaction(function () use ($order, $data, $staff) {
            $order->exists && $order->lockForChange();
            if (! empty($data['delivery_slot_id']) && ! empty($data['delivery_date'])) {
                DB::select('select pg_advisory_xact_lock(?)', [crc32("slot:{$data['delivery_date']}:{$data['delivery_slot_id']}")]);
            }

            return $this->save($order, $data, $staff);
        });
    }

    private function save(Order $order, array $data, bool $staff): Order
    {
        if ($order->exists) {
            $data['partner_id'] = $order->partner_id;
            $data = $this->guard($order, $data);
        }
        $priced = $this->price->handle($data, $staff, $order->exists ? $order : null);
        if ($order->exists && $priced['total'] < ($paid = $order->paidAmount())) {
            throw ValidationException::withMessages([array_key_exists('items', $data) ? 'items' : 'discount' => __('admin.orders.below_paid', ['sum' => number_format($paid / 100, 2, ',', ' ')])]);
        }

        $method = $this->method($data, $order, $staff);

        return DB::transaction(function () use ($order, $data, $staff, $priced, $method) {
            $partner = $priced['partner'];
            if ($partner) {
                $customer = null;
                $contact = ['name' => $partner->name, 'phone' => $data['customer']['phone'] ?? $partner->owner?->phone];
            } else {
                $customer = Customer::query()->firstOrNew(['phone' => $data['customer']['phone']]);
                $given = array_filter(['name' => $data['customer']['name'], 'email' => $data['customer']['email'] ?? null]);
                // An order fills only what the card lacks. Anyone may type any phone on the site (or the letters about
                // the real customer's orders would go to whoever typed their number); and staff correct the card in
                // its own screen, which saving some old order must not undo.
                $customer->fill(array_filter($given, fn ($value, $key) => blank($customer->{$key}), ARRAY_FILTER_USE_BOTH));
                // The language they ordered in is the one messages to them go in, until staff change it.
                $customer->locale ??= $data['locale'] ?? null;
                $customer->save();
                $contact = $data['customer'];
            }
            $fulfilment = Fulfilment::from($data['fulfilment']);
            $creating = ! $order->exists;

            $order->fill([
                'partner_id' => $partner?->id,
                'customer_id' => $customer?->id,
                'customer_name' => $contact['name'],
                'customer_phone' => $contact['phone'],
                'recipient_name' => $data['recipient']['name'] ?? null,
                'recipient_phone' => $data['recipient']['phone'] ?? null,
                'fulfilment' => $fulfilment,
                'address' => $fulfilment === Fulfilment::Delivery ? ($data['address'] ?? null) : null,
                'address_note' => $fulfilment === Fulfilment::Delivery ? ($data['address_note'] ?? null) : null,
                'address_from_recipient' => $fulfilment === Fulfilment::Delivery && (bool) ($data['address_from_recipient'] ?? false),
                'lat' => $fulfilment === Fulfilment::Delivery ? ($data['lat'] ?? null) : null,
                'lng' => $fulfilment === Fulfilment::Delivery ? ($data['lng'] ?? null) : null,
                'card_text' => $data['card_text'] ?? null,
                'comment' => $data['comment'] ?? ($creating ? null : $order->comment),
                'send_photo' => (bool) ($data['send_photo'] ?? true),
                'items_total' => $priced['items_total'],
                'delivery_price' => $priced['delivery_price'],
                'slot_price' => $priced['slot_price'],
                'discount' => $priced['discount'],
                'total' => $priced['total'],
                'payment_method_id' => $method->id,
            ]);
            // The same delivery keeps the zone and window as written on the order (they may be gone since).
            if (! $priced['kept_delivery']) {
                $order->fill([
                    'delivery_zone_id' => $priced['zone']?->id,
                    'zone_name' => $priced['zone']?->getTranslations('name') ?: null,
                    'delivery_date' => $priced['date']->toDateString(),
                    'delivery_slot_id' => $priced['slot']?->id,
                    'slot_from' => $priced['slot']?->from(),
                    'slot_to' => $priced['slot']?->to(),
                ]);
            }
            if ($staff) {
                $order->fill(collect($data)->only(['staff_note', 'notify', 'florist_id', 'courier_id'])->all());
            }
            if ($creating) {
                $order->fill([
                    'status' => OrderStatus::New,
                    'source' => $staff ? OrderSource::from($data['source'] ?? OrderSource::Phone->value) : OrderSource::Site,
                    'locale' => $data['locale'] ?? 'az',
                    'payment_status' => PaymentStatus::Pending,
                    'status_changed_at' => now(),
                ]);
            }
            $order->save();

            if ($priced['lines'] !== null) {
                $order->items()->delete();
                $order->items()->createMany($priced['lines']);
                $this->stock->handle($order, linesChanged: true);
            }
            $this->payment->handle($order->refresh(), $method);
            if ($creating) {
                $this->messages->send($order, MessageEvent::OrderPlaced);
                $this->alerts->newOrder($order);
            }

            return $order->load(['items', 'payments']);
        });
    }

    /**
     * What the order's status lets change (OrderStatus): nothing once cancelled; the lines and the discount until
     * it is made; the rest until it is delivered, then only the notes and the team. Lines sent as they are count
     * as not sent, so the agreed prices stay.
     */
    private function guard(Order $order, array $data): array
    {
        $status = $order->status;
        if ($status === OrderStatus::Cancelled) {
            throw ValidationException::withMessages(['status' => __('admin.orders.cancelled_locked')]);
        }
        if (array_key_exists('items', $data) && $this->sameLines($order, $data['items'])) {
            unset($data['items']);
        }
        if (! $status->linesEditable()) {
            if (array_key_exists('items', $data)) {
                throw ValidationException::withMessages(['items' => __('admin.orders.lines_locked')]);
            }
            if (array_key_exists('discount', $data) && (int) $data['discount'] !== (int) $order->discount) {
                throw ValidationException::withMessages(['discount' => __('admin.orders.lines_locked')]);
            }
        }
        // How to pay and the discount: the customer chose them on the site; once paid in full the money is in.
        if ($order->source === OrderSource::Site || $order->payment_status === PaymentStatus::Paid) {
            $why = __($order->source === OrderSource::Site ? 'admin.orders.payment_from_site' : 'admin.orders.payment_paid');
            if (array_key_exists('payment_method_id', $data) && (int) $data['payment_method_id'] !== (int) $order->payment_method_id) {
                throw ValidationException::withMessages(['payment_method_id' => $why]);
            }
            if (array_key_exists('discount', $data) && (int) $data['discount'] !== (int) $order->discount) {
                throw ValidationException::withMessages(['discount' => $why]);
            }
        }
        // Who placed it on the site and what they wrote stay theirs: a wrong customer is cancelled and placed anew.
        if ($order->source === OrderSource::Site && ! $order->partner_id) {
            $changed = $this->changed($data, [
                'customer.name' => $order->customer_name,
                'customer.phone' => $order->customer_phone,
                'comment' => $order->comment,
            ]);
            if ($changed !== null) {
                throw ValidationException::withMessages([$changed => __('admin.orders.customer_from_site')]);
            }
        }
        if (! $status->detailsEditable()) {
            $changed = PriceOrder::deliveryChanged($data, $order) ? 'delivery_date' : $this->changedDetail($order, $data);
            if ($changed !== null) {
                throw ValidationException::withMessages([$changed => __('admin.orders.details_locked')]);
            }
        }

        return $data;
    }

    private function sameLines(Order $order, array $items): bool
    {
        $line = fn (array $item) => [(int) $item['product_id'], (int) ($item['quantity'] ?? 1),
            ...array_map(fn ($key) => isset($item[$key]) ? (int) $item[$key] : null, ['stems', 'stem_option_id', 'packaging_id']),
            // The mixed bouquet's flowers, in order.
            array_map(fn (array $f) => [(int) $f['product_id'], isset($f['stem_option_id']) ? (int) $f['stem_option_id'] : null, (int) $f['stems']], $item['flowers'] ?? [])];
        $now = $order->items->sortBy('position')->map(fn ($item) => $line(['product_id' => $item->product_id, 'quantity' => $item->quantity, ...($item->choice ?? [])]))->values()->all();

        return $now === array_map($line, array_values($items));
    }

    /** The first of who, where and how to pay that is sent different from the order's, or null. */
    private function changedDetail(Order $order, array $data): ?string
    {
        $current = [
            'customer.phone' => $order->customer_phone,
            'recipient.name' => $order->recipient_name,
            'recipient.phone' => $order->recipient_phone,
            'address' => $order->address,
            'address_note' => $order->address_note,
            'card_text' => $order->card_text,
            'send_photo' => $order->send_photo,
            'payment_method_id' => $order->payment_method_id,
            ...($order->partner_id ? [] : ['customer.name' => $order->customer_name]),
        ];

        return $this->changed($data, $current);
    }

    /** The first of these keys (dotted) that is sent different from its value here, or null. */
    private function changed(array $data, array $current): ?string
    {
        $norm = fn ($value) => match (true) {
            $value === '' || $value === null => null,
            is_bool($value) => (string) (int) $value,
            default => (string) $value,
        };
        $sent = Arr::dot($data);
        foreach ($current as $key => $value) {
            if (array_key_exists($key, $sent) && $norm($sent[$key]) !== $norm($value)) {
                return $key;
            }
        }

        return null;
    }

    /** The chosen method, active for the storefront; when none is sent, the order's own or the first active. */
    private function method(array $data, Order $order, bool $staff): PaymentMethod
    {
        $id = $data['payment_method_id'] ?? $order->payment_method_id;
        $method = $id
            ? PaymentMethod::query()->when(! $staff, fn ($q) => $q->where('is_active', true))->find($id)
            : PaymentMethod::query()->where('is_active', true)->ordered()->first();

        return $method ?? throw ValidationException::withMessages(['payment_method_id' => __('admin.orders.method_unavailable')]);
    }
}
