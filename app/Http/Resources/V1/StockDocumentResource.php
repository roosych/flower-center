<?php

namespace App\Http\Resources\V1;

use App\Models\StockDocument;
use App\Models\StockDocumentLine;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin StockDocument */
class StockDocumentResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'type' => $this->type,
            'date' => $this->date->toDateString(),
            'source' => $this->source,
            'supplier' => $this->supplier,
            'reason' => $this->reason,
            'note' => $this->note,
            'total_cost' => $this->total_cost,
            'user' => $this->user ? ['id' => $this->user->id, 'name' => $this->user->name] : null,
            'lines_count' => $this->whenCounted('lines'),
            'quantity' => $this->whenHas('lines_sum_quantity', fn () => (int) $this->lines_sum_quantity),
            'lines' => $this->whenLoaded('lines', fn () => $this->lines->map(fn (StockDocumentLine $line) => [
                'id' => $line->id,
                'stock_item_id' => $line->stock_item_id,
                'name' => $line->item->name,
                'unit' => $line->item->unit,
                'quantity' => $line->quantity,
                'expected' => $line->expected,
                'difference' => $line->expected !== null ? $line->quantity - $line->expected : null,
                'cost' => $line->cost,
            ])),
            'created_at' => $this->created_at,
        ];
    }
}
