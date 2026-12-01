<?php

namespace App\Http\Resources\V1;

use App\Models\Story;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin Story */
class StoryResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'title' => $this->getTranslations('title'),
            'is_active' => $this->is_active,
            'starts_on' => $this->starts_on?->toDateString(),
            'ends_on' => $this->ends_on?->toDateString(),
            'position' => $this->position,
            'slides_count' => $this->whenCounted('slides'),
            // The tile's picture: its own, else the first slide's photo.
            'cover' => $this->whenLoaded('slides', fn () => $this->coverUrl()),
            'cover_image' => ($cover = $this->getFirstMedia('cover')) ? new MediaResource($cover) : null,
            'slides' => StorySlideResource::collection($this->whenLoaded('slides')),
            'updated_at' => $this->updated_at,
        ];
    }
}
