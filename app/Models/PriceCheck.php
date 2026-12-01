<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * A daily price check: someone looked all the prices over on `checked_on` (the shop's day) and saved what they
 * changed, nothing if the prices were right. The home page reminds until today's is done.
 */
#[Fillable(['user_id', 'checked_on', 'items'])]
class PriceCheck extends Model
{
    protected function casts(): array
    {
        return ['checked_on' => 'date', 'items' => 'array'];
    }

    /** @return BelongsTo<User, $this> */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public static function today(): string
    {
        return now(config('app.shop_timezone'))->toDateString();
    }

    public static function last(): ?self
    {
        return static::query()->with('user:id,name')->latest('id')->first();
    }

    /** @return array<string, mixed>|null */
    public function summary(): array
    {
        return [
            'id' => $this->id,
            'checked_on' => $this->checked_on->toDateString(),
            'at' => $this->created_at?->toIso8601String(),
            'user' => $this->user ? ['id' => $this->user->id, 'name' => $this->user->name] : null,
            'changed' => count($this->items ?? []),
            'changes' => $this->items ?? [],
        ];
    }
}
