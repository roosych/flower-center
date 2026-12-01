<?php

namespace App\Http\Resources\V1;

use App\Http\Resources\V1\Concerns\ShowcaseFields;
use App\Models\Tag;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** An occasion or a recipient collection as the admin panel edits it. @mixin Tag */
class TagResource extends JsonResource
{
    use ShowcaseFields;

    public function toArray(Request $request): array
    {
        return [...$this->showcaseFields(), 'type' => $this->type];
    }
}
