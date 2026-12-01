<?php

namespace App\Http\Resources\V1;

use App\Http\Resources\V1\Concerns\ShowcaseFields;
use App\Models\Category;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** A category as the admin panel edits it. @mixin Category */
class CategoryResource extends JsonResource
{
    use ShowcaseFields;

    public function toArray(Request $request): array
    {
        return [
            ...$this->showcaseFields(),
            'parent_id' => $this->parent_id,
            'children_count' => $this->whenCounted('children'),
        ];
    }
}
