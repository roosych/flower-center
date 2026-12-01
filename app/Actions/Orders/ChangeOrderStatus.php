<?php

namespace App\Actions\Orders;

use App\Actions\Stock\SyncOrderStock;
use App\Enums\OrderStatus;
use App\Enums\PaymentStatus;
use App\Enums\StockMovementReason;
use App\Messaging\OrderMessages;
use App\Models\Order;
use App\Models\Payment;
use App\Models\PaymentMethod;
use App\Models\StockMovement;
use App\Support\Stock\StockLedger;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Moves an order on the board, along the roads OrderStatus::canMoveTo() allows: forward by any number of steps,
 * back for a mistake (a delivered one only to "ready"), a cancelled one restored. Cancelling needs a reason,
 * is refused once money was taken (there are no refunds yet) and drops the money still awaited.
 *
 * The stock follows the column: written off from "ready" on, given back when moved back before it. An order that
 * took flowers off the stock, cancelled, asks what becomes of its flowers (`stock`): `return` puts them back on the shelf, `write_off` gives
 * them back as the order's and writes them off at once — so the history shows both, and restoring the order
 * takes fresh flowers. A partner's order delivered gets its day to be paid by.
 */
class ChangeOrderStatus
{
    public const STOCK_RETURN = 'return';

    public const STOCK_WRITE_OFF = 'write_off';

    public function __construct(private SyncOrderPayment $payment, private SyncOrderStock $stock, private StockLedger $ledger, private OrderMessages $messages) {}

    public function handle(Order $order, OrderStatus $status, ?string $reason = null, ?string $stock = null): Order
    {
        // Checked and done under the order's lock: two moves at once would both write the flowers off.
        return DB::transaction(fn () => $this->move($order->lockForChange(), $status, $reason, $stock));
    }

    private function move(Order $order, OrderStatus $status, ?string $reason, ?string $stock): Order
    {
        if ($status === $order->status) {
            return $order;
        }
        if (! $order->status->canMoveTo($status)) {
            throw ValidationException::withMessages(['status' => __('admin.orders.move_not_allowed', [
                'from' => __('admin.orders.statuses.'.$order->status->value),
                'to' => __('admin.orders.statuses.'.$status->value),
            ])]);
        }
        $cancelling = $status === OrderStatus::Cancelled;
        if ($cancelling) {
            if (blank($reason)) {
                throw ValidationException::withMessages(['reason' => __('admin.orders.cancel_reason_required')]);
            }
            if ($order->paidAmount() > 0) {
                throw ValidationException::withMessages(['status' => __('admin.orders.cancel_paid')]);
            }
        }
        $taken = $cancelling ? $this->taken($order) : [];
        if ($taken !== [] && ! in_array($stock, [self::STOCK_RETURN, self::STOCK_WRITE_OFF], true)) {
            throw ValidationException::withMessages(['stock' => __('admin.orders.cancel_stock_required')]);
        }

        $reopened = $order->status === OrderStatus::Cancelled;
        $writeOff = $stock === self::STOCK_WRITE_OFF ? $taken : [];

        $order->status = $status;
        $order->status_changed_at = now();
        $order->cancel_reason = $cancelling ? trim($reason) : null;
        $order->cancelled_at = $cancelling ? now() : null;
        $order->delivered_at = $status === OrderStatus::Delivered ? ($order->delivered_at ?? now()) : null;
        // A partner's order is owed from its delivery, to be paid within the partner's days.
        $order->due_on = $order->partner_id && $order->delivered_at
            ? $order->delivered_at->copy()->setTimezone(config('app.shop_timezone'))->addDays((int) $order->partner?->payment_days)->toDateString()
            : null;
        $order->save();
        // Made: written off; cancelled or moved back: given back.
        $this->stock->handle($order);
        // Cancelled after it was made, the flowers spent: they leave the stock as a write-off of this order.
        foreach ($writeOff as $item => $quantity) {
            $this->ledger->post($item, -$quantity, StockMovementReason::WriteOff, ['order_id' => $order->id]);
        }

        if ($cancelling) {
            $order->payments()->where('status', PaymentStatus::Pending->value)->each(fn (Payment $p) => $p->update(['status' => PaymentStatus::Cancelled]));
            $order->refreshPaymentStatus();
        }
        if ($reopened) {
            $method = $order->paymentMethod ?? PaymentMethod::query()->where('is_active', true)->ordered()->first();
            $method && $this->payment->handle($order, $method);
        }
        // The customer hears of it (once per status; not of a restored order going back to "new").
        if ($event = OrderMessages::eventFor($status)) {
            $this->messages->send($order, $event);
        }

        return $order;
    }

    /** @return array<int, int> what the order has written off so far, by stock item */
    private function taken(Order $order): array
    {
        return StockMovement::query()->where('order_id', $order->id)->where('reason', StockMovementReason::Order->value)
            ->groupBy('stock_item_id')->selectRaw('stock_item_id, -sum(quantity) as taken')
            ->pluck('taken', 'stock_item_id')->map(fn ($n) => (int) $n)->filter(fn (int $n) => $n > 0)->all();
    }
}
