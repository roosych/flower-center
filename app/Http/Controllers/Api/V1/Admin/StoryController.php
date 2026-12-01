<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Actions\Catalog\Reorder;
use App\Enums\Permission;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\Admin\Stories\SaveStoryRequest;
use App\Http\Requests\Api\V1\Admin\Stories\SaveStorySlideRequest;
use App\Http\Resources\V1\StoryResource;
use App\Http\Resources\V1\StorySlideResource;
use App\Models\Story;
use App\Models\StorySlide;
use App\Support\Translations;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Gate;

/** The stories on the site's home page and their slides, in the order they are shown. */
class StoryController extends Controller
{
    public function index(): AnonymousResourceCollection
    {
        Gate::authorize(Permission::StoriesManage->value);

        return StoryResource::collection(Story::query()->with(['media', 'slides.media'])->withCount('slides')->orderBy('position')->get());
    }

    public function show(Story $story): StoryResource
    {
        Gate::authorize(Permission::StoriesManage->value);

        return new StoryResource($story->load(['media', 'slides.media'])->loadCount('slides'));
    }

    public function store(SaveStoryRequest $request): JsonResponse
    {
        $story = new Story($request->safe()->except('title'));
        $story->setTranslations('title', Translations::clean($request->validated('title')))->save();

        return (new StoryResource($story->load(['media', 'slides.media'])->loadCount('slides')))->response()->setStatusCode(201);
    }

    public function update(SaveStoryRequest $request, Story $story): StoryResource
    {
        $story->fill($request->safe()->except('title'));
        if ($request->has('title')) {
            $story->setTranslations('title', Translations::clean($request->validated('title')));
        }
        $story->save();

        return new StoryResource($story->load(['media', 'slides.media'])->loadCount('slides'));
    }

    public function destroy(Story $story): Response
    {
        Gate::authorize(Permission::StoriesManage->value);
        // The slides' photos go with them (the media library deletes them on each model).
        $story->slides()->get()->each(fn (StorySlide $slide) => $slide->setRelation('story', $story)->delete());
        $story->delete();

        return response()->noContent();
    }

    /** The tile's own picture; any photo, cut to fill the tile. */
    public function uploadCover(Request $request, Story $story): StoryResource
    {
        Gate::authorize(Permission::StoriesManage->value);
        $request->validate(['image' => ['required', 'image', 'mimes:jpeg,png,webp', 'max:12288']]);
        $story->addMediaFromRequest('image')->toMediaCollection('cover');
        $story->touch();

        return new StoryResource($story->load(['media', 'slides.media'])->loadCount('slides'));
    }

    public function deleteCover(Story $story): Response
    {
        Gate::authorize(Permission::StoriesManage->value);
        $story->clearMediaCollection('cover');
        $story->touch();

        return response()->noContent();
    }

    public function reorder(Request $request, Reorder $reorder): Response
    {
        Gate::authorize(Permission::StoriesManage->value);
        $data = $request->validate(['ids' => ['required', 'array', 'min:1'], 'ids.*' => ['integer', 'distinct']]);
        $reorder->handle(Story::query(), $data['ids']);

        return response()->noContent();
    }

    public function storeSlide(SaveStorySlideRequest $request, Story $story): JsonResponse
    {
        $slide = $story->slides()->make()->setRelation('story', $story);
        $this->fillSlide($slide, $request)->save();

        return (new StorySlideResource($slide->load('media')))->response()->setStatusCode(201);
    }

    public function updateSlide(SaveStorySlideRequest $request, Story $story, StorySlide $slide): StorySlideResource
    {
        abort_unless($slide->story_id === $story->id, 404);
        $this->fillSlide($slide->setRelation('story', $story), $request)->save();

        return new StorySlideResource($slide->load('media'));
    }

    public function destroySlide(Story $story, StorySlide $slide): Response
    {
        Gate::authorize(Permission::StoriesManage->value);
        abort_unless($slide->story_id === $story->id, 404);
        $slide->setRelation('story', $story)->delete();

        return response()->noContent();
    }

    public function reorderSlides(Request $request, Story $story, Reorder $reorder): Response
    {
        Gate::authorize(Permission::StoriesManage->value);
        $data = $request->validate(['ids' => ['required', 'array', 'min:1'], 'ids.*' => ['integer', 'distinct']]);
        $reorder->handle(StorySlide::query()->where('story_id', $story->id), $data['ids']);
        $story->touch();

        return response()->noContent();
    }

    /** Any photo: the slide and the tile cut it to fill (cover), so no size is required; vertical suits best. */
    public function uploadPhoto(Request $request, Story $story, StorySlide $slide): StorySlideResource
    {
        Gate::authorize(Permission::StoriesManage->value);
        abort_unless($slide->story_id === $story->id, 404);
        $request->validate(['image' => ['required', 'image', 'mimes:jpeg,png,webp', 'max:12288']]);
        $slide->addMediaFromRequest('image')->toMediaCollection('photo');
        $story->touch();

        return new StorySlideResource($slide->load('media'));
    }

    public function deletePhoto(Story $story, StorySlide $slide): Response
    {
        Gate::authorize(Permission::StoriesManage->value);
        abort_unless($slide->story_id === $story->id, 404);
        $slide->clearMediaCollection('photo');
        $story->touch();

        return response()->noContent();
    }

    private function fillSlide(StorySlide $slide, SaveStorySlideRequest $request): StorySlide
    {
        foreach (['title', 'text', 'button_text'] as $field) {
            $slide->setTranslations($field, Translations::clean($request->validated($field)));
        }
        $slide->button_url = $request->validated('button_url') ?: null;
        if ($request->has('background')) {
            $slide->background = strtoupper($request->validated('background'));
        }

        return $slide;
    }
}
