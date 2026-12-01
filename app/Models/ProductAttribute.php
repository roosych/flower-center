<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Table;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** One characteristic of a product: a chosen value of a list attribute, or a number attribute's number. */
#[Table('product_attribute')]
#[Fillable(['attribute_id', 'attribute_value_id', 'number'])]
class ProductAttribute extends Model
{
    public $timestamps = false;

    protected function casts(): array
    {
        return ['number' => 'float'];
    }

    public function attribute(): BelongsTo
    {
        return $this->belongsTo(Attribute::class);
    }

    public function value(): BelongsTo
    {
        return $this->belongsTo(AttributeValue::class, 'attribute_value_id');
    }
}
