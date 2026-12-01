<?php

namespace App\Enums;

/** Where one payment is. Cash stays `pending` until the courier hands the money in. */
enum PaymentStatus: string
{
    case Pending = 'pending';
    case Paid = 'paid';
    case Failed = 'failed';
    case Cancelled = 'cancelled';
    case Refunded = 'refunded';
    case PartiallyRefunded = 'partially_refunded';

    /** The money is (still, at least partly) with the shop. */
    public function isPaid(): bool
    {
        return $this === self::Paid || $this === self::PartiallyRefunded;
    }

    /** Nothing more will happen to it by itself. */
    public function isFinal(): bool
    {
        return in_array($this, [self::Failed, self::Cancelled, self::Refunded], true);
    }
}
