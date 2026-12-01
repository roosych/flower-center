<?php

namespace Tests\Feature\Delivery;

use App\Enums\Permission;
use App\Models\DeliveryClosure;
use App\Models\DeliverySlot;
use App\Models\DeliveryZone;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class DeliveryTest extends TestCase
{
    use RefreshDatabase;

    // Baku, Fountain Square; Sumgait is ~30 km north.
    private const CENTER = [40.3703, 49.8352];

    private const SUMGAIT = [40.5897, 49.6686];

    public function test_delivery_needs_permission(): void
    {
        $this->actingAsStaff(Permission::DeliveryView);

        $this->getJson('/api/v1/admin/delivery/zones')->assertOk();
        $this->postJson('/api/v1/admin/delivery/zones', [])->assertForbidden();
    }

    public function test_circle_zone_and_which_zone_a_point_is_in(): void
    {
        $this->actingAsStaff(Permission::DeliveryView, Permission::DeliveryManage);

        $this->postJson('/api/v1/admin/delivery/zones', [
            'name' => ['az' => 'Mərkəz', 'ru' => 'Центр'],
            'shape' => 'circle', 'center_lat' => self::CENTER[0], 'center_lng' => self::CENTER[1], 'radius_m' => 5000,
            'price' => 500, 'free_from' => 10000, 'lead_minutes' => 180,
        ])->assertCreated()
            ->assertJsonPath('data.geometry.type', 'Polygon')
            ->assertJsonPath('data.radius_m', 5000);
        $wide = $this->postJson('/api/v1/admin/delivery/zones', [
            'name' => ['az' => 'Abşeron'], 'shape' => 'circle', 'center_lat' => self::CENTER[0], 'center_lng' => self::CENTER[1], 'radius_m' => 50000, 'price' => 1500,
        ])->assertCreated()->json('data.id');

        // Inside both: the smaller zone. 3 km north of the centre.
        $this->getJson('/api/v1/store/delivery/zone-at?lat=40.397&lng=49.8352&locale=ru')->assertOk()->assertJsonPath('data.name', 'Центр');
        $this->getJson('/api/v1/store/delivery/zone-at?lat='.self::SUMGAIT[0].'&lng='.self::SUMGAIT[1])->assertOk()->assertJsonPath('data.id', $wide);
        // Ganja: nothing.
        $this->getJson('/api/v1/store/delivery/zone-at?lat=40.68&lng=46.36')->assertNotFound();

        // Switched off zones are not offered.
        DeliveryZone::find($wide)->update(['is_active' => false]);
        $this->getJson('/api/v1/store/delivery/zone-at?lat='.self::SUMGAIT[0].'&lng='.self::SUMGAIT[1])->assertNotFound();
        $this->getJson('/api/v1/store/delivery/zones')->assertJsonCount(1, 'data')->assertJsonPath('data.0.feature.geometry.type', 'Polygon');
    }

    public function test_polygon_zone_is_checked_and_reshaped(): void
    {
        $this->actingAsStaff(Permission::DeliveryView, Permission::DeliveryManage);
        $square = [[49.80, 40.35], [49.90, 40.35], [49.90, 40.42], [49.80, 40.42]];

        $id = $this->postJson('/api/v1/admin/delivery/zones', ['name' => ['az' => 'Kvadrat'], 'shape' => 'polygon', 'polygon' => $square, 'price' => 0])
            ->assertCreated()->json('data.id');
        $this->getJson('/api/v1/admin/delivery/zones/at?lat=40.38&lng=49.85')->assertJsonPath('data.id', $id);

        // A bow tie crosses itself.
        $this->patchJson("/api/v1/admin/delivery/zones/{$id}", ['shape' => 'polygon', 'polygon' => [[49.80, 40.35], [49.90, 40.42], [49.90, 40.35], [49.80, 40.42]]])
            ->assertJsonValidationErrors('polygon');
        // Two points are not an area; a circle needs its centre.
        $this->patchJson("/api/v1/admin/delivery/zones/{$id}", ['polygon' => [[49.8, 40.3], [49.9, 40.4]]])->assertJsonValidationErrors('polygon');
        $this->patchJson("/api/v1/admin/delivery/zones/{$id}", ['shape' => 'circle'])->assertJsonValidationErrors(['center_lat', 'radius_m']);

        // Redrawn as a circle elsewhere: the old square no longer counts.
        $this->patchJson("/api/v1/admin/delivery/zones/{$id}", ['shape' => 'circle', 'center_lat' => self::SUMGAIT[0], 'center_lng' => self::SUMGAIT[1], 'radius_m' => 3000])
            ->assertOk()->assertJsonPath('data.polygon', null);
        $this->getJson('/api/v1/admin/delivery/zones/at?lat=40.38&lng=49.85')->assertJsonPath('data', null);
    }

    public function test_slots_follow_weekdays_lead_time_and_days_off_in_baku_time(): void
    {
        $zone = DeliveryZone::create(['name' => ['az' => 'Mərkəz'], 'shape' => 'circle', 'center_lat' => self::CENTER[0], 'center_lng' => self::CENTER[1], 'radius_m' => 5000, 'lead_minutes' => 120]);
        DeliverySlot::create(['starts_at' => '10:00', 'ends_at' => '12:00', 'weekdays' => [1, 2, 3, 4, 5, 6, 7]]);
        DeliverySlot::create(['starts_at' => '14:00', 'ends_at' => '16:00', 'weekdays' => [1, 2, 3, 4, 5, 6, 7], 'price' => 300]);
        // Weekends only.
        DeliverySlot::create(['starts_at' => '08:00', 'ends_at' => '10:00', 'weekdays' => [6, 7]]);

        // Wednesday 2026-12-02, 11:30 in Baku (07:30 UTC): 10:00 has passed, 14:00 is 2.5 h away (lead 2 h).
        $this->travelTo(CarbonImmutable::parse('2026-12-02 07:30:00', 'UTC'));
        $this->getJson("/api/v1/store/delivery/slots?date=2026-12-02&zone={$zone->id}")->assertOk()
            ->assertJsonPath('data.slots.*.from', ['10:00', '14:00'])
            ->assertJsonPath('data.slots.0.reason', 'too_late')
            ->assertJsonPath('data.slots.1.available', true)
            ->assertJsonPath('data.slots.1.price', 300);

        // At 12:30 in Baku, 14:00 is too close.
        $this->travelTo(CarbonImmutable::parse('2026-12-02 08:30:00', 'UTC'));
        $this->getJson("/api/v1/store/delivery/slots?date=2026-12-02&zone={$zone->id}")->assertJsonPath('data.slots.1.reason', 'too_late');

        // Saturday has the early window; a day off closes everything, with its reason.
        $this->getJson('/api/v1/store/delivery/slots?date=2026-12-05')->assertJsonPath('data.slots.0.from', '08:00');
        DeliveryClosure::create(['date' => '2026-12-05', 'reason' => ['az' => 'Bayram', 'ru' => 'Праздник']]);
        $this->getJson('/api/v1/store/delivery/slots?date=2026-12-05&locale=ru')
            ->assertJsonPath('data.closed', true)
            ->assertJsonPath('data.reason', 'Праздник')
            ->assertJsonPath('data.slots.0.available', false);

        $days = $this->getJson("/api/v1/store/delivery/days?zone={$zone->id}&days=4")->assertOk()->json('data');
        $this->assertSame(['2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05'], array_column($days, 'date'));
        // Today nothing is left; Saturday is off.
        $this->assertSame([false, true, true, false], array_column($days, 'available'));
    }

    public function test_slot_and_closure_validation(): void
    {
        $this->actingAsStaff(Permission::DeliveryView, Permission::DeliveryManage);

        $this->postJson('/api/v1/admin/delivery/slots', ['starts_at' => '12:00', 'ends_at' => '10:00', 'weekdays' => [8]])
            ->assertJsonValidationErrors(['ends_at', 'weekdays.0']);
        $this->postJson('/api/v1/admin/delivery/slots', ['starts_at' => '10:00', 'ends_at' => '12:00', 'weekdays' => [5, 1, 3]])
            ->assertCreated()->assertJsonPath('data.weekdays', [1, 3, 5])->assertJsonPath('data.starts_at', '10:00');

        $this->postJson('/api/v1/admin/delivery/closures', ['date' => '2027-03-20', 'reason' => ['az' => 'Novruz']])->assertCreated();
        $this->postJson('/api/v1/admin/delivery/closures', ['date' => '2027-03-20'])->assertJsonValidationErrors('date');
        $this->getJson('/api/v1/admin/delivery/closures')->assertJsonPath('data.0.reason.az', 'Novruz');
    }
}
