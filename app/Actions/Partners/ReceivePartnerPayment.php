<?php

namespace App\Actions\Partners;

use App\Actions\Orders\SyncOrderPayment;
use App\Enums\OrderStatus;
use App\Enums\PaymentStatus;
use App\Models\Order;
use App\Models\Partner;
use App\Models\PartnerPayment;
use App\Models\PaymentMethod;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * A partner brought money (cash, a transfer): it is spread over its unpaid orders, oldest first — delivered ones by
 * their day to pay, then those still to come. Each share is a paid payment of that order; what the order still
 * awaits is re-sized. More than is owed is not taken. Undone as a whole (a mistake): the shares go, the orders
 * await their money again.
 */
class ReceivePartnerPayment
{
    public function __construct(private SyncOrderPayment $sync) {}

    public function handle(Partner $partner, int $amount, PaymentMethod $method, string $paidOn, ?string $note, User $by): PartnerPayment
    {
        return DB::transaction(function () use ($partner, $amount, $method, $paidOn, $note, $by) {
            $orders = $partner->orders()
                ->where('status', '!=', OrderStatus::Cancelled->value)
                ->whereRaw(Order::unpaidSql().' > 0')
                ->select('orders.*')->selectRaw(Order::unpaidSql().' as unpaid')
                ->orderByRaw('due_on asc nulls last')->orderBy('delivery_date')->orderBy('id')
                ->lockForUpdate()
                ->get();
            $owed = (int) $orders->sum('unpaid');
            if ($amount > $owed) {
                throw ValidationException::withMessages(['amount' => __('partners.payment_too_much', ['sum' => number_format($owed / 100, 2, '.', ' ')])]);
            }

            $payment = $partner->payments()->create([
                'payment_method_id' => $method->id, 'amount' => $amount, 'paid_on' => $paidOn, 'note' => $note, 'received_by' => $by->id,
            ]);
            $left = $amount;
            foreach ($orders as $order) {
                if ($left === 0) {
                    break;
                }
                $share = min($left, (int) $order->unpaid);
                $left -= $share;
                $order->payments()->create([
                    'partner_payment_id' => $payment->id,
                    'payment_method_id' => $method->id,
                    'gateway' => $method->gateway,
                    'amount' => $share,
                    'status' => PaymentStatus::Paid,
                    'paid_at' => now(),
                    'received_by' => $by->id,
                ]);
                $this->resync($order);
                activity()->performedOn($order)->causedBy($by)->event('updated')
                    ->withChanges(['attributes' => ['payment_received' => $share]])->log('payment_received');
            }
            activity()->performedOn($partner)->causedBy($by)->event('updated')
                ->withChanges(['attributes' => ['payment_received' => $amount]])->log('payment_received');

            return $payment->load(['method', 'receiver', 'shares.order']);
        });
    }

    public function revert(PartnerPayment $payment, User $by): void
    {
        DB::transaction(function () use ($payment, $by) {
            $orders = Order::query()->whereIn('id', $payment->shares()->pluck('order_id'))->get();
            $payment->shares()->delete();
            $orders->each(fn (Order $order) => $this->resync($order));
            activity()->performedOn($payment->partner)->causedBy($by)->event('updated')
                ->withChanges(['old' => ['payment_received' => $payment->amount]])->log('payment_reverted');
            $payment->delete();
        });
    }

    /** What the order still awaits, after a share came or went. A cancelled order awaits nothing. */
    private function resync(Order $order): void
    {
        $order = Order::query()->with('paymentMethod')->find($order->id);
        $method = $order->paymentMethod ?? PaymentMethod::query()->where('is_active', true)->ordered()->first();
        if ($order->status === OrderStatus::Cancelled || $method === null) {
            $order->refreshPaymentStatus();

            return;
        }
        $this->sync->handle($order, $method);
    }
}
