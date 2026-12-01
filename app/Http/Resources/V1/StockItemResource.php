<?php

namespace App\Http\Resources\V1;

use App\Models\StockItem;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** A stock item with what is on hand, reserved by waiting orders and left to sell (when selected with them). @mixin StockItem */
class StockItemResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $available = $this->resource->getAttribute('available');

        return [
            'id' => $this->id,
            'name' => $this->name,
            'kind' => $this->kind,
            'unit' => $this->unit,
            'sku' => $this->sku,
            'min_quantity' => $this->min_quantity,
            'cost' => $this->cost,
            'is_active' => $this->is_active,
            'note' => $this->note,
            'on_hand' => (int) $this->resource->getAttribute('on_hand'),
            'reserved' => (int) $this->resource->getAttribute('reserved'),
            'available' => (int) $available,
            'low' => $this->min_quantity !== null && (int) $available <= $this->min_quantity,
            'created_at' => $this->created_at,
        ];
    }
}
