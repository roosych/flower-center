<?php

namespace App\Http\Resources\V1;

use App\Models\StorySlide;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin StorySlide */
class StorySlideResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $photo = $this->getFirstMedia('photo');

        return [
            'id' => $this->id,
            'title' => $this->getTranslations('title'),
            'text' => $this->getTranslations('text'),
            'button_text' => $this->getTranslations('button_text'),
            'button_url' => $this->button_url,
            'background' => $this->background,
            'position' => $this->position,
            'photo' => $photo ? new MediaResource($photo) : null,
        ];
    }
}
