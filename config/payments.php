<?php

use App\Payments\Gateways\CashGateway;

return [
    /*
     * Gateways a payment method may use: code → class implementing App\Payments\Contracts\PaymentGateway.
     * A bank or acquiring provider is added here; the owner then picks it on a method in the panel.
     */
    'gateways' => [
        'cash' => CashGateway::class,
    ],
];
