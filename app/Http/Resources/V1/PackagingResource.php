<?php

namespace App\Http\Resources\V1;

use App\Models\Packaging;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin Packaging */
class PackagingResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $image = $this->getFirstMedia('image');

        return [
            'id' => $this->id,
            'name' => $this->getTranslations('name'),
            'price' => $this->price,
            'stock_item_id' => $this->stock_item_id,
            'is_active' => $this->is_active,
            'position' => $this->position,
            'image' => $image ? new MediaResource($image) : null,
            'products_count' => $this->whenCounted('products'),
        ];
    }
}
