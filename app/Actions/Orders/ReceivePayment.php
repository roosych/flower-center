<?php

namespace App\Actions\Orders;

use App\Enums\OrderStatus;
use App\Enums\PaymentStatus;
use App\Models\Payment;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/** The courier (or the shop) has the money: a waiting payment becomes paid, and the order with it once covered. */
class ReceivePayment
{
    public function handle(Payment $payment, User $by): Payment
    {
        return DB::transaction(function () use ($payment, $by) {
            // A double tap waits for the first and then finds the money already taken.
            $payment->order->lockForChange();
            $payment->refresh();
            if ($payment->status !== PaymentStatus::Pending) {
                throw ValidationException::withMessages(['payment' => __('admin.orders.payment_not_pending')]);
            }
            if ($payment->order->status === OrderStatus::Cancelled) {
                throw ValidationException::withMessages(['payment' => __('admin.orders.payment_cancelled_order')]);
            }
            $payment->update(['status' => PaymentStatus::Paid, 'paid_at' => now(), 'received_by' => $by->id]);
            $payment->order->refreshPaymentStatus();
            activity()->performedOn($payment->order)->causedBy($by)->event('updated')
                ->withChanges(['attributes' => ['payment_received' => $payment->amount]])->log('payment_received');

            return $payment;
        });
    }
}
