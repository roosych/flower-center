<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Actions\Catalog\Reorder;
use App\Enums\Permission;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\Admin\Delivery\SaveSlotRequest;
use App\Http\Requests\Api\V1\Admin\Delivery\SaveZoneRequest;
use App\Models\DeliveryClosure;
use App\Models\DeliverySlot;
use App\Models\DeliveryZone;
use App\Support\DeliverySchedule;
use App\Support\Translations;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;

/** Delivery zones on the map, time windows and days off. Money in qəpik. */
class DeliveryController extends Controller
{
    public function zones(): JsonResponse
    {
        Gate::authorize(Permission::DeliveryView->value);

        return response()->json(['data' => DeliveryZone::query()->ordered()->get()->map(fn (DeliveryZone $z) => $this->zone($z))]);
    }

    public function storeZone(SaveZoneRequest $request): JsonResponse
    {
        $zone = $this->fillZone(new DeliveryZone, $request->validated());

        return response()->json(['data' => $this->zone($zone)], 201);
    }

    public function showZone(DeliveryZone $zone): JsonResponse
    {
        Gate::authorize(Permission::DeliveryView->value);

        return response()->json(['data' => $this->zone($zone)]);
    }

    public function updateZone(SaveZoneRequest $request, DeliveryZone $zone): JsonResponse
    {
        return response()->json(['data' => $this->zone($this->fillZone($zone, $request->validated()))]);
    }

    public function destroyZone(DeliveryZone $zone): Response
    {
        Gate::authorize(Permission::DeliveryManage->value);
        $zone->delete();

        return response()->noContent();
    }

    public function reorderZones(Request $request, Reorder $reorder): Response
    {
        Gate::authorize(Permission::DeliveryManage->value);
        $data = $request->validate(['ids' => ['required', 'array', 'min:1'], 'ids.*' => ['integer', 'distinct']]);
        $reorder->handle(DeliveryZone::query(), $data['ids']);

        return response()->noContent();
    }

    /** Which zone a point falls in: `?lat=&lng=`. */
    public function zoneAt(Request $request): JsonResponse
    {
        Gate::authorize(Permission::DeliveryView->value);
        $data = $request->validate(['lat' => ['required', 'numeric', 'between:-90,90'], 'lng' => ['required', 'numeric', 'between:-180,180']]);
        $zone = DeliveryZone::at((float) $data['lat'], (float) $data['lng']);

        return response()->json(['data' => $zone ? $this->zone($zone) : null]);
    }

    /** Time windows by their start. */
    public function slots(): JsonResponse
    {
        Gate::authorize(Permission::DeliveryView->value);

        return response()->json(['data' => DeliverySlot::query()->orderBy('starts_at')->orderBy('ends_at')->get()->map(fn (DeliverySlot $s) => $this->slot($s))]);
    }

    public function storeSlot(SaveSlotRequest $request): JsonResponse
    {
        $slot = DeliverySlot::create($this->slotData($request->validated()));

        return response()->json(['data' => $this->slot($slot)], 201);
    }

    public function updateSlot(SaveSlotRequest $request, DeliverySlot $slot): JsonResponse
    {
        $slot->update($this->slotData($request->validated()));

        return response()->json(['data' => $this->slot($slot->refresh())]);
    }

    public function destroySlot(DeliverySlot $slot): Response
    {
        Gate::authorize(Permission::DeliveryManage->value);
        $slot->delete();

        return response()->noContent();
    }

    /** Days off from today on (`?past=1` with the past ones too). */
    public function closures(Request $request): JsonResponse
    {
        Gate::authorize(Permission::DeliveryView->value);
        $today = CarbonImmutable::now(config('app.shop_timezone'))->toDateString();

        return response()->json(['data' => DeliveryClosure::query()
            ->when(! $request->boolean('past'), fn ($q) => $q->whereDate('date', '>=', $today))
            ->orderBy('date')->get()
            ->map(fn (DeliveryClosure $c) => ['id' => $c->id, 'date' => $c->date->format('Y-m-d'), 'reason' => $c->getTranslations('reason') ?: null])]);
    }

    public function storeClosure(Request $request): JsonResponse
    {
        Gate::authorize(Permission::DeliveryManage->value);
        $data = $request->validate([
            'date' => ['required', 'date_format:Y-m-d', Rule::unique('delivery_closures', 'date')],
            ...Translations::rules('reason', max: 100),
        ], ['date.unique' => __('admin.delivery.closure_exists')]);

        $closure = new DeliveryClosure(['date' => $data['date']]);
        $closure->setTranslations('reason', Translations::clean($data['reason'] ?? null))->save();

        return response()->json(['data' => ['id' => $closure->id, 'date' => $data['date'], 'reason' => $closure->getTranslations('reason') ?: null]], 201);
    }

    public function destroyClosure(DeliveryClosure $closure): Response
    {
        Gate::authorize(Permission::DeliveryManage->value);
        $closure->delete();

        return response()->noContent();
    }

    /** What a customer sees for a day and a zone: `?date=Y-m-d&zone_id=`. */
    public function schedule(Request $request, DeliverySchedule $schedule): JsonResponse
    {
        Gate::authorize(Permission::DeliveryView->value);
        $data = $request->validate(['date' => ['required', 'date_format:Y-m-d'], 'zone_id' => ['sometimes', 'nullable', 'integer', Rule::exists('delivery_zones', 'id')]]);
        $zone = isset($data['zone_id']) ? DeliveryZone::find($data['zone_id']) : null;

        return response()->json(['data' => $schedule->day(CarbonImmutable::parse($data['date'], config('app.shop_timezone')), $zone)]);
    }

    private function fillZone(DeliveryZone $zone, array $data): DeliveryZone
    {
        $zone->fill(collect($data)->except(['name', 'description'])->all());
        foreach (['name', 'description'] as $field) {
            if (array_key_exists($field, $data)) {
                $zone->setTranslations($field, Translations::clean($data[$field]));
            }
        }
        // Only the drawing of the current shape is kept.
        if ($zone->shape === DeliveryZone::CIRCLE) {
            $zone->polygon = null;
        } else {
            $zone->fill(['center_lat' => null, 'center_lng' => null, 'radius_m' => null]);
        }
        $zone->save();

        return $zone;
    }

    private function zone(DeliveryZone $zone): array
    {
        return [
            'id' => $zone->id,
            'name' => $zone->getTranslations('name'),
            'description' => $zone->getTranslations('description') ?: null,
            'color' => $zone->color,
            'shape' => $zone->shape,
            'center_lat' => $zone->center_lat,
            'center_lng' => $zone->center_lng,
            'radius_m' => $zone->radius_m,
            'polygon' => $zone->polygon,
            'geometry' => $zone->geometry(),
            'price' => $zone->price,
            'free_from' => $zone->free_from,
            'min_order' => $zone->min_order,
            'lead_minutes' => $zone->lead_minutes,
            'is_active' => $zone->is_active,
            'position' => $zone->position,
        ];
    }

    private function slotData(array $data): array
    {
        if (isset($data['weekdays'])) {
            $data['weekdays'] = collect($data['weekdays'])->map(fn ($d) => (int) $d)->sort()->values()->all();
        }

        return $data;
    }

    private function slot(DeliverySlot $slot): array
    {
        return [
            'id' => $slot->id,
            'starts_at' => $slot->from(),
            'ends_at' => $slot->to(),
            'weekdays' => $slot->weekdays,
            'price' => $slot->price,
            'capacity' => $slot->capacity,
            'is_active' => $slot->is_active,
        ];
    }
}
