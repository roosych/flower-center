<?php

namespace App\Actions\Orders;

use App\Enums\PaymentStatus;
use App\Models\Order;
use App\Models\Payment;
use App\Models\PaymentMethod;
use App\Payments\Data\Charge;
use App\Support\SiteSettings;

class SyncOrderPayment
{
    /**
     * One open payment for what is still owed: opened when the order is placed, re-sized when the total changes,
     * replaced when the method changes. Paid ones stay as they are.
     */
    public function handle(Order $order, PaymentMethod $method): void
    {
        $order->load('payments');
        $owed = max(0, $order->total - $order->paidAmount());
        $open = $order->payments->first(fn (Payment $p) => $p->status === PaymentStatus::Pending);

        if ($open && ($open->payment_method_id !== $method->id || $owed === 0)) {
            $open->update(['status' => PaymentStatus::Cancelled]);
            $open = null;
        }
        if ($open && $open->amount !== $owed) {
            $open->update(['amount' => $owed]);
        }
        if (! $open && $owed > 0) {
            $result = $method->paymentGateway()->charge(new Charge(
                amount: $owed,
                reference: "order-{$order->number}",
                description: app(SiteSettings::class)->shopName()." #{$order->number}",
                locale: $order->locale,
            ));
            $order->payments()->create([
                'payment_method_id' => $method->id,
                'gateway' => $method->gateway,
                'amount' => $owed,
                'status' => $result->status,
                'reference' => $result->reference,
                'redirect_url' => $result->redirectUrl,
                'message' => $result->message,
                'paid_at' => $result->status->isPaid() ? now() : null,
            ]);
        }
        $order->refreshPaymentStatus();
    }
}
