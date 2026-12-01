<?php

namespace App\Enums;

/**
 * The road of an order, as the columns of the board: new → confirmed (called back) → ready (made, photo sent)
 * → delivered. Cancelled lies beside it, with a reason.
 *
 * What may be done in each: the lines and the discount change until it is made (new, confirmed); who, where and
 * when — until it is delivered; a delivered one keeps only its notes and team; a cancelled one is only restored.
 * A delivered order goes back only one step (a mistake) and is not cancelled.
 */
enum OrderStatus: string
{
    case New = 'new';
    case Confirmed = 'confirmed';
    case Ready = 'ready';
    case Delivered = 'delivered';
    case Cancelled = 'cancelled';

    /** Still to be done. */
    public function isOpen(): bool
    {
        return $this !== self::Delivered && $this !== self::Cancelled;
    }

    /** It is made: its flowers are written off the stock (before, they are only reserved). */
    public function takesStock(): bool
    {
        return $this === self::Ready || $this === self::Delivered;
    }

    /** Waiting to be made: its flowers are reserved. */
    public function reservesStock(): bool
    {
        return $this === self::New || $this === self::Confirmed;
    }

    /** The lines and the discount may change: it is not made yet. */
    public function linesEditable(): bool
    {
        return $this->reservesStock();
    }

    /** The customer, recipient, delivery, card and payment method may change: it has not gone yet. */
    public function detailsEditable(): bool
    {
        return $this->isOpen();
    }

    /** Where it may be moved from here. */
    public function canMoveTo(self $to): bool
    {
        return match ($this) {
            self::Cancelled => $to !== self::Cancelled,
            self::Delivered => $to === self::Ready,
            default => $to !== $this,
        };
    }

    /** @return list<string> */
    public static function values(): array
    {
        return array_map(fn (self $status) => $status->value, self::cases());
    }
}
