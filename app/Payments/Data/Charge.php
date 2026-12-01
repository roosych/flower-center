<?php

namespace App\Payments\Data;

/** What is being paid for: the amount in qəpik, our payment's reference and where to come back to. */
final readonly class Charge
{
    public function __construct(
        public int $amount,
        public string $reference,
        public string $description,
        public string $currency = 'AZN',
        public string $locale = 'az',
        public ?string $returnUrl = null,
    ) {}
}
