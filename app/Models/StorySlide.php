<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Spatie\Activitylog\Models\Concerns\LogsActivity;
use Spatie\Activitylog\Support\LogOptions;
use Spatie\Image\Enums\Fit;
use Spatie\MediaLibrary\HasMedia;
use Spatie\MediaLibrary\InteractsWithMedia;
use Spatie\MediaLibrary\MediaCollections\Models\Media;
use Spatie\Translatable\HasTranslations;

/**
 * One screen of a story: a vertical photo (optional), a title and text over the background colour, a button that
 * leads somewhere on the site. Changing a slide touches its story, so a visitor who has seen it sees it as new.
 */
#[Fillable(['title', 'text', 'button_text', 'button_url', 'background', 'position'])]
class StorySlide extends Model implements HasMedia
{
    use HasTranslations, InteractsWithMedia, LogsActivity;

    public array $translatable = ['title', 'text', 'button_text'];

    protected $touches = ['story'];

    protected function casts(): array
    {
        return ['position' => 'integer'];
    }

    protected static function booted(): void
    {
        static::creating(function (self $slide) {
            $slide->position = $slide->position ?: (int) static::query()->where('story_id', $slide->story_id)->max('position') + 1;
        });
    }

    public function getActivitylogOptions(): LogOptions
    {
        return LogOptions::defaults()->logOnly(['title', 'text', 'button_text', 'button_url', 'background'])->logOnlyDirty()->dontLogEmptyChanges();
    }

    public function story(): BelongsTo
    {
        return $this->belongsTo(Story::class);
    }

    /** `story` for the slide itself (up to 1080×1920), `tile` for the story's tile when this slide is the first. */
    public function registerMediaCollections(): void
    {
        $this->addMediaCollection('photo')
            ->singleFile()
            ->acceptsMimeTypes(['image/jpeg', 'image/png', 'image/webp'])
            ->registerMediaConversions(function (?Media $media = null) {
                $this->addMediaConversion('story')->fit(Fit::Max, 1080, 1920)->format('webp')->nonQueued();
                $this->addMediaConversion('tile')->fit(Fit::Crop, 320, 400)->format('webp')->nonQueued();
            });
    }
}
