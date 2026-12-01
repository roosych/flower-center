<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Actions\Settings\SaveSettingsAction;
use App\Enums\Permission;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\Admin\Settings\UpdateSettingsRequest;
use App\Http\Resources\V1\MediaResource;
use App\Support\SiteSettings;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Gate;

/** The shop's contacts and the storefront's search-engine defaults, with the default share image. */
class SettingsController extends Controller
{
    public function show(SiteSettings $settings): JsonResponse
    {
        Gate::authorize(Permission::SettingsManage->value);

        return $this->respond($settings);
    }

    /** Partial: send only the groups and fields that change. */
    public function update(UpdateSettingsRequest $request, SaveSettingsAction $save, SiteSettings $settings): JsonResponse
    {
        $save->handle($request->validated());

        return $this->respond($settings);
    }

    /** The default share image (og:image): JPEG, PNG or WebP up to 5 MB, cropped to 1200×630. */
    public function uploadOgImage(Request $request, SiteSettings $settings): JsonResponse
    {
        Gate::authorize(Permission::SettingsManage->value);
        $request->validate(['image' => ['required', 'image', 'mimes:jpeg,png,webp', 'max:5120', 'dimensions:min_width=600,min_height=315']]);

        $settings->seoRecord()->addMediaFromRequest('image')->toMediaCollection('og_image');
        activity()->performedOn($settings->seoRecord())->event('updated')->log('og_image');

        return $this->respond($settings);
    }

    public function deleteOgImage(SiteSettings $settings): Response
    {
        Gate::authorize(Permission::SettingsManage->value);
        $settings->seoRecord()->clearMediaCollection('og_image');

        return response()->noContent();
    }

    /** The logo for the storefront and the panel: PNG, WebP or JPEG up to 4 MB, best a PNG with a transparent background. */
    public function uploadLogo(Request $request, SiteSettings $settings): JsonResponse
    {
        Gate::authorize(Permission::SettingsManage->value);
        $request->validate(['image' => ['required', 'image', 'mimes:png,webp,jpeg', 'max:4096', 'dimensions:min_width=200,min_height=50']]);

        $media = $settings->brandRecord()->addMediaFromRequest('image')->toMediaCollection('logo');
        // The pages reserve the logo's place before it loads: its size as it is shown (the "site" conversion).
        [$width, $height] = getimagesize($media->getPath('site')) ?: [0, 0];
        $media->setCustomProperty('width', $width)->setCustomProperty('height', $height)->save();
        activity()->performedOn($settings->seoRecord())->event('updated')->log('logo');

        return $this->respond($settings);
    }

    public function deleteLogo(SiteSettings $settings): Response
    {
        Gate::authorize(Permission::SettingsManage->value);
        $settings->brandRecord()->clearMediaCollection('logo');
        activity()->performedOn($settings->seoRecord())->event('updated')->log('logo');

        return response()->noContent();
    }

    /** The site's and the panel's icon (the browser's tab, a phone's home screen): square, PNG, WebP or JPEG. */
    public function uploadFavicon(Request $request, SiteSettings $settings): JsonResponse
    {
        Gate::authorize(Permission::SettingsManage->value);
        $request->validate(['image' => ['required', 'image', 'mimes:png,webp,jpeg', 'max:2048', 'dimensions:min_width=180,min_height=180']]);

        $settings->brandRecord()->addMediaFromRequest('image')->toMediaCollection('favicon');
        activity()->performedOn($settings->brandRecord())->event('updated')->log('favicon');

        return $this->respond($settings);
    }

    public function deleteFavicon(SiteSettings $settings): Response
    {
        Gate::authorize(Permission::SettingsManage->value);
        $settings->brandRecord()->clearMediaCollection('favicon');
        activity()->performedOn($settings->brandRecord())->event('updated')->log('favicon');

        return response()->noContent();
    }

    /**
     * The panel's name (APP_NAME: the tab's title, the logo's alt), the logo and the icon, before sign-in too (all are
     * on the storefront anyway).
     */
    public function brand(SiteSettings $settings): JsonResponse
    {
        return response()->json(['data' => ['name' => config('app.name'), 'logo' => $settings->logo(), 'favicon' => $settings->favicon()]]);
    }

    private function respond(SiteSettings $settings): JsonResponse
    {
        $image = $settings->seoRecord()->getFirstMedia('og_image');
        $logo = $settings->brandRecord()->getFirstMedia('logo');
        $favicon = $settings->brandRecord()->getFirstMedia('favicon');

        return response()->json(['data' => [
            ...$settings->all(),
            'og_image' => $image ? new MediaResource($image) : null,
            'logo' => $logo ? new MediaResource($logo) : null,
            'favicon' => $favicon ? new MediaResource($favicon) : null,
            // For previews of storefront addresses in the panel.
            'storefront_url' => rtrim((string) config('app.storefront_url'), '/'),
        ]]);
    }
}
