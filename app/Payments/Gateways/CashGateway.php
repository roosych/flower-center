<?php

namespace App\Payments\Gateways;

use App\Enums\PaymentStatus;
use App\Payments\Data\Charge;
use App\Payments\Data\PaymentResult;

/**
 * Cash to the courier on delivery. Nothing to ask anyone: the payment waits until the courier
 * marks the money received, and money is given back by hand.
 */
class CashGateway extends Gateway
{
    public function code(): string
    {
        return 'cash';
    }

    public function name(): string
    {
        return __('admin.payments.gateways.cash');
    }

    public function isOnline(): bool
    {
        return false;
    }

    public function charge(Charge $charge): PaymentResult
    {
        return new PaymentResult(PaymentStatus::Pending, amount: $charge->amount);
    }

    public function status(string $reference): ?PaymentResult
    {
        return null;
    }

    public function refund(string $reference, int $amount): PaymentResult
    {
        return new PaymentResult(PaymentStatus::Refunded, $reference, amount: $amount);
    }
}
