<?php

namespace App\Http\Resources\V1;

use App\Models\Attribute;
use App\Models\AttributeValue;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin Attribute */
class AttributeResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->getTranslations('name'),
            'code' => $this->code,
            'type' => $this->type,
            'unit' => $this->getTranslations('unit') ?: null,
            'is_filterable' => $this->is_filterable,
            'is_visible' => $this->is_visible,
            'position' => $this->position,
            'values' => $this->whenLoaded('values', fn () => $this->values->map(fn (AttributeValue $value) => [
                'id' => $value->id,
                'name' => $value->getTranslations('name'),
                'code' => $value->code,
            ])),
            'values_count' => $this->whenCounted('values'),
            'created_at' => $this->created_at,
            'updated_at' => $this->updated_at,
        ];
    }
}
