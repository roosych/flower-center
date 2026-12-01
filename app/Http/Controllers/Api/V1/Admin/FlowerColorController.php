<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Actions\Catalog\Reorder;
use App\Enums\Permission;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\Admin\Catalog\SaveFlowerColorRequest;
use App\Http\Resources\V1\FlowerColorResource;
use App\Models\FlowerColor;
use App\Support\Slugger;
use App\Support\Translations;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\ValidationException;

/** The shop's colours of flowers: constructors choose from them, names and swatches come from here. */
class FlowerColorController extends Controller
{
    public function index(): AnonymousResourceCollection
    {
        Gate::authorize(Permission::ProductsView->value);

        return FlowerColorResource::collection(FlowerColor::query()->withCount('productColors')->orderBy('position')->orderBy('id')->get());
    }

    public function store(SaveFlowerColorRequest $request): JsonResponse
    {
        $color = new FlowerColor($request->safe()->except('name', 'code'));
        $this->fill($color, $request);

        return (new FlowerColorResource($color->loadCount('productColors')))->response()->setStatusCode(201);
    }

    public function update(SaveFlowerColorRequest $request, FlowerColor $flowerColor): FlowerColorResource
    {
        $flowerColor->fill($request->safe()->except('name', 'code'));
        $this->fill($flowerColor, $request);

        return new FlowerColorResource($flowerColor->loadCount('productColors'));
    }

    /** Only one no product uses; one in use is hidden instead. */
    public function destroy(FlowerColor $flowerColor): Response
    {
        Gate::authorize(Permission::ProductsUpdate->value);
        if ($count = $flowerColor->productColors()->distinct()->count('product_id')) {
            throw ValidationException::withMessages(['color' => __('admin.flower_colors.in_use', ['count' => $count])]);
        }
        $flowerColor->delete();

        return response()->noContent();
    }

    public function reorder(Request $request, Reorder $reorder): Response
    {
        Gate::authorize(Permission::ProductsUpdate->value);
        $data = $request->validate(['ids' => ['required', 'array', 'min:1'], 'ids.*' => ['integer', 'distinct']]);
        $reorder->handle(FlowerColor::query(), $data['ids']);

        return response()->noContent();
    }

    /** Name as sent; the code as sent, or (none yet) made from the Azerbaijani name and kept unique. */
    private function fill(FlowerColor $color, SaveFlowerColorRequest $request): void
    {
        if ($request->has('name')) {
            $color->setTranslations('name', Translations::clean($request->validated('name')));
        }
        if ($request->filled('code')) {
            $color->code = $request->validated('code');
        } elseif (! $color->code) {
            $base = Slugger::make((string) $color->getTranslation('name', 'az'), 'az') ?: 'reng';
            $code = $base;
            for ($n = 2; FlowerColor::query()->where('code', $code)->whereKeyNot($color->id)->exists(); $n++) {
                $code = "{$base}-{$n}";
            }
            $color->code = $code;
        }
        $color->save();
    }
}
