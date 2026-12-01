<?php

namespace App\Http\Controllers\Api\V1\Store;

use App\Http\Controllers\Controller;
use App\Models\DeliveryZone;
use App\Support\DeliverySchedule;
use App\Support\Storefront;
use App\Support\Translations;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/**
 * Delivery on the storefront: the zones on a map (the customer picks one; a manager calls back for the address),
 * which zone a point is in, and the days and time windows still open. Money in qəpik, times in Baku time.
 */
class DeliveryController extends Controller
{
    public function zones(Request $request): JsonResponse
    {
        $locale = Storefront::locale($request->query('locale'))->value;

        return response()->json(['data' => DeliveryZone::query()->where('is_active', true)->ordered()->get()
            ->map(fn (DeliveryZone $zone) => $this->zone($zone, $locale))]);
    }

    /** `?lat=&lng=`: the zone there, or 404 "we do not deliver there yet". */
    public function zoneAt(Request $request): JsonResponse
    {
        $data = $request->validate(['lat' => ['required', 'numeric', 'between:-90,90'], 'lng' => ['required', 'numeric', 'between:-180,180']]);
        $zone = DeliveryZone::at((float) $data['lat'], (float) $data['lng']);
        abort_if($zone === null, 404, __('admin.delivery.zone_not_found'));

        return response()->json(['data' => $this->zone($zone, Storefront::locale($request->query('locale'))->value)]);
    }

    /** The next days (`?days=`, 14 by default, up to 60) with whether any window is open, for `?zone=`. */
    public function days(Request $request, DeliverySchedule $schedule): JsonResponse
    {
        $data = $request->validate(['zone' => ['sometimes', 'integer', Rule::exists('delivery_zones', 'id')->where('is_active', true)], 'days' => ['sometimes', 'integer', 'between:1,60']]);
        $zone = isset($data['zone']) ? DeliveryZone::find($data['zone']) : null;

        return response()->json(['data' => $schedule->days($zone, (int) ($data['days'] ?? 14))]);
    }

    /** The windows of `?date=Y-m-d` for `?zone=`: each open or why not (`closed`, `too_late`). */
    public function slots(Request $request, DeliverySchedule $schedule): JsonResponse
    {
        $data = $request->validate(['date' => ['required', 'date_format:Y-m-d', 'after_or_equal:2000-01-01', 'before:2100-01-01'], 'zone' => ['sometimes', 'integer', Rule::exists('delivery_zones', 'id')->where('is_active', true)]]);
        $zone = isset($data['zone']) ? DeliveryZone::find($data['zone']) : null;
        $day = $schedule->day(CarbonImmutable::parse($data['date'], config('app.shop_timezone')), $zone);
        $day['reason'] = Translations::pick($day['reason'], Storefront::locale($request->query('locale'))->value);

        return response()->json(['data' => $day]);
    }

    private function zone(DeliveryZone $zone, string $locale): array
    {
        return [
            'id' => $zone->id,
            'name' => $zone->getTranslation('name', $locale),
            'description' => $zone->getTranslation('description', $locale) ?: null,
            'color' => $zone->color,
            'price' => $zone->price,
            'free_from' => $zone->free_from,
            'min_order' => $zone->min_order,
            'lead_minutes' => $zone->lead_minutes,
            // A GeoJSON Feature, ready for the map.
            'feature' => ['type' => 'Feature', 'properties' => ['id' => $zone->id, 'color' => $zone->color], 'geometry' => $zone->geometry()],
        ];
    }
}
