<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Enums\Permission;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\Admin\Partners\SavePriceGroupRequest;
use App\Models\PriceGroup;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\ValidationException;

/** Wholesale price groups: a percent off retail for their partners; one of them is given to new partners. */
class PriceGroupController extends Controller
{
    public function index(): JsonResponse
    {
        Gate::authorize(Permission::PartnersView->value);

        return response()->json(['data' => PriceGroup::query()->withCount('partners')->orderBy('discount_percent')->orderBy('name')->get()
            ->map(fn (PriceGroup $g) => $this->row($g))]);
    }

    public function store(SavePriceGroupRequest $request): JsonResponse
    {
        return response()->json(['data' => $this->row($this->save(new PriceGroup, $request->validated()))], 201);
    }

    public function update(SavePriceGroupRequest $request, PriceGroup $priceGroup): JsonResponse
    {
        return response()->json(['data' => $this->row($this->save($priceGroup, $request->validated()))]);
    }

    /** Only an empty group goes: its partners are moved to another first. */
    public function destroy(PriceGroup $priceGroup): Response
    {
        Gate::authorize(Permission::PartnersManage->value);
        if ($priceGroup->partners()->exists()) {
            throw ValidationException::withMessages(['price_group' => __('partners.group_in_use')]);
        }
        $priceGroup->delete();

        return response()->noContent();
    }

    private function save(PriceGroup $group, array $data): PriceGroup
    {
        return DB::transaction(function () use ($group, $data) {
            $group->fill($data)->save();
            if ($group->is_default) {
                PriceGroup::query()->whereKeyNot($group->id)->where('is_default', true)->update(['is_default' => false]);
            }

            return $group->loadCount('partners');
        });
    }

    private function row(PriceGroup $g): array
    {
        return [
            'id' => $g->id, 'name' => $g->name, 'discount_percent' => $g->discount_percent, 'is_default' => $g->is_default,
            'note' => $g->note, 'partners_count' => (int) $g->partners_count,
        ];
    }
}
