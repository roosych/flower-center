<?php

namespace App\Actions\Orders;

use App\Models\Order;
use App\Models\User;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

/**
 * The photo of the made bouquet, kept with the order (one: a new one replaces it). The customer sees it on the
 * order's page. The file's name is random: the media folder's numbers run in a row, the name must not be guessed.
 * `$fromTelegram` — the staff member who sent it in the group, for the activity log; a panel upload logs its user itself.
 */
class SaveBouquetPhoto
{
    /** A phone camera gives up to ~50 MP; beyond that a small file may still unpack past the memory resizing has. */
    private const MAX_PIXELS = 60_000_000;

    public function handle(Order $order, string $path, string $extension, ?User $fromTelegram = null): void
    {
        $size = @getimagesize($path);
        if (! $size || $size[0] * $size[1] > self::MAX_PIXELS) {
            throw ValidationException::withMessages(['image' => __('admin.orders.bouquet_photo_too_big')]);
        }
        $replaced = $order->getFirstMedia('bouquet') !== null;
        $order->addMedia($path)
            ->usingFileName(Str::random(24).'.'.strtolower($extension))
            ->toMediaCollection('bouquet');

        activity()->performedOn($order)->event('updated')
            ->when($fromTelegram, fn ($log) => $log->causedBy($fromTelegram))
            ->withProperties(array_filter(['replaced' => $replaced, 'telegram' => $fromTelegram !== null]))
            ->log('bouquet_photo');
    }
}
