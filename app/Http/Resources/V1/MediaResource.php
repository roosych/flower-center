<?php

namespace App\Http\Resources\V1;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Spatie\MediaLibrary\MediaCollections\Models\Media;

/** An uploaded image: the original and its ready sizes, with the alt text per language. @mixin Media */
class MediaResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->file_name,
            'mime_type' => $this->mime_type,
            'size' => $this->size,
            'url' => $this->getUrl(),
            'conversions' => collect($this->getGeneratedConversions())
                ->filter()
                ->mapWithKeys(fn ($done, string $conversion) => [$conversion => $this->getUrl($conversion)]),
            'alt' => $this->getCustomProperty('alt', []),
        ];
    }
}
