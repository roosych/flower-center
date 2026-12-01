<?php

namespace App\Messaging;

use App\Models\Customer;
use App\Models\PartnerUser;

/** Whom a message goes to: their phone (SMS, WhatsApp), e-mail (letters) and language. */
final readonly class Recipient
{
    public function __construct(
        public ?string $phone,
        public ?string $email = null,
        public string $locale = 'az',
    ) {}

    public static function customer(Customer $customer): self
    {
        return new self($customer->phone, $customer->email, $customer->locale ?: 'az');
    }

    public static function partnerUser(PartnerUser $user): self
    {
        return new self($user->phone, null, $user->locale instanceof \BackedEnum ? $user->locale->value : ($user->locale ?: 'az'));
    }
}
