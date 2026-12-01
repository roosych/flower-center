<?php

namespace App\Http\Resources\V1;

use App\Models\FlowerColor;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin FlowerColor */
class FlowerColorResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'code' => $this->code,
            'name' => $this->getTranslations('name'),
            'hex' => $this->hex,
            'is_active' => $this->is_active,
            'position' => $this->position,
            'products_count' => $this->whenCounted('productColors'),
        ];
    }
}
