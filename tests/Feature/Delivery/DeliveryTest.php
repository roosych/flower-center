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

    public function test_slots_are_changed_and_removed_and_stay_a_proper_window(): void
    {
        $this->actingAsStaff(Permission::DeliveryView, Permission::DeliveryManage);
        $slot = DeliverySlot::create(['starts_at' => '10:00', 'ends_at' => '12:00', 'weekdays' => [1, 2, 3, 4, 5]]);

        $this->patchJson("/api/v1/admin/delivery/slots/{$slot->id}", ['price' => 300, 'capacity' => 5])->assertOk()
            ->assertJsonPath('data.price', 300)->assertJsonPath('data.capacity', 5)->assertJsonPath('data.starts_at', '10:00');
        // Only one end sent: checked against the other one as saved.
        $this->patchJson("/api/v1/admin/delivery/slots/{$slot->id}", ['ends_at' => '13:00'])->assertOk()->assertJsonPath('data.ends_at', '13:00');
        $this->patchJson("/api/v1/admin/delivery/slots/{$slot->id}", ['starts_at' => '14:00'])->assertJsonValidationErrors('ends_at');
        $this->patchJson("/api/v1/admin/delivery/slots/{$slot->id}", ['ends_at' => '09:00'])->assertJsonValidationErrors('ends_at');
        $this->assertSame(['10:00', '13:00'], [$slot->fresh()->from(), $slot->fresh()->to()]);

        $this->getJson('/api/v1/admin/delivery/slots')->assertOk()->assertJsonCount(1, 'data');
        $this->deleteJson("/api/v1/admin/delivery/slots/{$slot->id}")->assertNoContent();
        $this->getJson('/api/v1/admin/delivery/slots')->assertJsonCount(0, 'data');
    }

    public function test_zones_are_shown_changed_ordered_and_removed(): void
    {
        $this->actingAsStaff(Permission::DeliveryView, Permission::DeliveryManage);
        $make = fn (string $name) => DeliveryZone::create(['name' => ['az' => $name], 'shape' => 'circle', 'center_lat' => self::CENTER[0], 'center_lng' => self::CENTER[1], 'radius_m' => 3000]);
        $a = $make('A');
        $b = $make('B');

        $this->getJson("/api/v1/admin/delivery/zones/{$a->id}")->assertOk()->assertJsonPath('data.name.az', 'A')->assertJsonPath('data.radius_m', 3000);
        // A circle stays a circle: a polygon is not taken without switching the shape.
        $this->patchJson("/api/v1/admin/delivery/zones/{$a->id}", ['polygon' => [[49.8, 40.3], [49.9, 40.3], [49.9, 40.4]]])->assertJsonValidationErrors('polygon');
        $this->patchJson("/api/v1/admin/delivery/zones/{$a->id}", ['radius_m' => 8000, 'price' => 700])->assertOk()->assertJsonPath('data.radius_m', 8000);
        // The area follows the new radius: 6 km north is now inside.
        $this->getJson('/api/v1/admin/delivery/zones/at?lat=40.424&lng=49.8352')->assertOk()->assertJsonPath('data.id', $a->id);

        $this->postJson('/api/v1/admin/delivery/zones/reorder', ['ids' => [$b->id, $a->id]])->assertNoContent();
        $this->getJson('/api/v1/admin/delivery/zones')->assertJsonPath('data.*.id', [$b->id, $a->id]);
        $this->postJson('/api/v1/admin/delivery/zones/reorder', ['ids' => [$b->id]])->assertJsonValidationErrors('ids');

        $this->deleteJson("/api/v1/admin/delivery/zones/{$b->id}")->assertNoContent();
        $this->getJson("/api/v1/admin/delivery/zones/{$b->id}")->assertNotFound();
    }

    public function test_a_day_off_is_removed_and_the_schedule_shows_a_day(): void
    {
        $this->travelTo(CarbonImmutable::parse('2026-12-02 06:00:00', 'UTC'));
        $this->actingAsStaff(Permission::DeliveryView, Permission::DeliveryManage);
        DeliverySlot::create(['starts_at' => '14:00', 'ends_at' => '16:00', 'weekdays' => [1, 2, 3, 4, 5, 6, 7]]);
        $closure = DeliveryClosure::create(['date' => '2026-12-05', 'reason' => ['az' => 'Bayram']]);

        $this->getJson('/api/v1/admin/delivery/schedule?date=2026-12-05')->assertOk()->assertJsonPath('data.closed', true);
        $this->getJson('/api/v1/admin/delivery/schedule?date=05.12.2026')->assertJsonValidationErrors('date');
        $this->getJson('/api/v1/admin/delivery/schedule?date=2026-12-05&zone_id=999')->assertJsonValidationErrors('zone_id');

        $this->deleteJson("/api/v1/admin/delivery/closures/{$closure->id}")->assertNoContent();
        $this->getJson('/api/v1/admin/delivery/schedule?date=2026-12-05')->assertJsonPath('data.closed', false)->assertJsonPath('data.slots.0.available', true);
    }
}
