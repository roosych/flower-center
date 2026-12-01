<?php

namespace App\Payments\Data;

use App\Enums\PaymentStatus;

/**
 * What a gateway answered: the payment's status, the bank's id for it, the page to send the customer to
 * (online, while pending) and the bank's message when it failed.
 */
final readonly class PaymentResult
{
    public function __construct(
        public PaymentStatus $status,
        public ?string $reference = null,
        public ?string $redirectUrl = null,
        public ?string $message = null,
        public ?int $amount = null,
    ) {}
}
