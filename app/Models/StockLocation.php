<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;

/** Where stock is kept. One for now (the main one); shops of their own may come later. */
#[Fillable(['name', 'is_default'])]
class StockLocation extends Model
{
    protected function casts(): array
    {
        return ['is_default' => 'boolean'];
    }

    public static function main(): self
    {
        return static::query()->where('is_default', true)->firstOrFail();
    }
}
