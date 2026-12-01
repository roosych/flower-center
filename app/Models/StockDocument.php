<?php

namespace App\Models;

use App\Enums\StockDocumentType;
use App\Enums\StockSource;
use App\Enums\WriteOffReason;
use Illuminate\Database\Eloquent\Casts\Attribute;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * A receipt, a write-off or a count with its lines. Posted at once (App\Actions\Stock\PostStockDocument) and never
 * edited: a mistake is undone by deleting the document, which takes its movements back.
 */
class StockDocument extends Model
{
    protected $guarded = ['id'];

    protected function casts(): array
    {
        return [
            'type' => StockDocumentType::class,
            'source' => StockSource::class,
            'reason' => WriteOffReason::class,
            'date' => 'date:Y-m-d',
            'total_cost' => 'integer',
        ];
    }

    /** "№12": what the activity log calls it. */
    protected function name(): Attribute
    {
        return Attribute::get(fn () => '№'.$this->id);
    }

    public function lines(): HasMany
    {
        return $this->hasMany(StockDocumentLine::class)->orderBy('position');
    }

    public function location(): BelongsTo
    {
        return $this->belongsTo(StockLocation::class, 'stock_location_id');
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class)->withTrashed();
    }
}
