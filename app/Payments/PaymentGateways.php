<?php

namespace App\Payments;

use App\Models\PaymentMethod;
use App\Payments\Contracts\PaymentGateway;
use InvalidArgumentException;

/** The gateways this shop can use, from config/payments.php: code → class. */
class PaymentGateways
{
    /** @return array<string, PaymentGateway> */
    public function all(): array
    {
        return collect(config('payments.gateways'))
            ->map(fn (string $class) => app($class))
            ->filter(fn ($gateway) => $gateway instanceof PaymentGateway)
            ->all();
    }

    /** @return list<string> */
    public function codes(): array
    {
        return array_keys($this->all());
    }

    public function get(string $code): PaymentGateway
    {
        return $this->all()[$code] ?? throw new InvalidArgumentException("Unknown payment gateway [{$code}].");
    }

    /** The method's gateway, set up with the method's settings. */
    public function for(PaymentMethod $method): PaymentGateway
    {
        return $this->get($method->gateway)->withSettings($method->settings ?? []);
    }
}
