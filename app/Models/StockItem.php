<?php

namespace App\Models;

use App\Enums\StockKind;
use App\Enums\StockUnit;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Spatie\Activitylog\Models\Concerns\LogsActivity;
use Spatie\Activitylog\Support\LogOptions;

/**
 * Something counted in the stock: a flower of a variety and height ("Роза Freedom 60 см"), greenery, wrapping,
 * a toy. Its quantity is in `stock_levels`, changed only through App\Support\Stock\StockLedger.
 */
#[Fillable(['name', 'kind', 'unit', 'sku', 'min_quantity', 'cost', 'is_active', 'note'])]
class StockItem extends Model
{
    use LogsActivity;

    protected function casts(): array
    {
        return [
            'kind' => StockKind::class,
            'unit' => StockUnit::class,
            'min_quantity' => 'integer',
            'cost' => 'integer',
            'is_active' => 'boolean',
        ];
    }

    public function getActivitylogOptions(): LogOptions
    {
        return LogOptions::defaults()->logOnly(['name', 'kind', 'unit', 'sku', 'min_quantity', 'cost', 'is_active'])->logOnlyDirty()->dontLogEmptyChanges();
    }

    public function levels(): HasMany
    {
        return $this->hasMany(StockLevel::class);
    }

    public function movements(): HasMany
    {
        return $this->hasMany(StockMovement::class);
    }
}
