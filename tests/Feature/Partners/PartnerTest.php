<?php

namespace Tests\Feature\Partners;

use App\Enums\Permission;
use App\Models\Partner;
use App\Models\PartnerUser;
use App\Models\PriceGroup;
use App\Models\User;
use App\Sms\Contracts\SmsSender;
use App\Sms\Senders\ArraySmsSender;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\PersonalAccessToken;
use Tests\TestCase;

class PartnerTest extends TestCase
{
    use RefreshDatabase;

    private const PHONE = '+994501112233';

    private function sms(): ArraySmsSender
    {
        return app(SmsSender::class);
    }

    /** Asks for a code and reads it from the SMS, as the person would. */
    private function code(string $phone = self::PHONE): string
    {
        $this->postJson('/api/v1/partner/auth/code', ['phone' => $phone])->assertStatus(202);
        preg_match('/\d{6}/', $this->sms()->last($phone), $m);

        return $m[0];
    }

    private function verify(string $code, string $phone = self::PHONE)
    {
        return $this->postJson('/api/v1/partner/auth/verify', ['phone' => $phone, 'code' => $code, 'device_name' => 'iPhone']);
    }

    private function bearer(string $token): array
    {
        return ['Authorization' => "Bearer {$token}"];
    }

    public function test_a_new_number_applies_and_waits_for_approval(): void
    {
        $signup = $this->verify($this->code())->assertOk()->json('data.signup_token');
        $this->assertNotEmpty($signup);

        $token = $this->postJson('/api/v1/partner/auth/register', [
            'signup_token' => $signup, 'name' => 'Rauf', 'company' => 'Gül Evi', 'type' => 'shop', 'voen' => '1234567890', 'device_name' => 'iPhone',
        ])->assertCreated()
            ->assertJsonPath('data.partner.status', 'pending')
            ->assertJsonPath('data.user.role', 'owner')
            ->json('data.token');

        $this->getJson('/api/v1/partner/me', $this->bearer($token))->assertOk()->assertJsonPath('data.partner.name', 'Gül Evi');
        // The signup token is spent.
        $this->postJson('/api/v1/partner/auth/register', ['signup_token' => $signup, 'name' => 'X', 'company' => 'Y', 'type' => 'shop', 'device_name' => 'x'])
            ->assertUnprocessable()->assertJsonValidationErrors('signup_token');

        // Approved in the panel: the owner is told by SMS.
        $this->actingAsStaff(Permission::PartnersView, Permission::PartnersManage);
        $partner = Partner::query()->first();
        $this->getJson('/api/v1/admin/partners')->assertOk()->assertJsonPath('meta.counts.pending', 1);
        $this->postJson("/api/v1/admin/partners/{$partner->id}/approve")->assertOk()->assertJsonPath('data.status', 'active');
        $this->assertStringContainsString('Gül Evi', $this->sms()->last(self::PHONE));
        $this->postJson("/api/v1/admin/partners/{$partner->id}/approve")->assertUnprocessable();
    }

    public function test_a_known_number_signs_in_and_a_code_is_guarded(): void
    {
        $partner = Partner::create(['name' => 'Flora', 'type' => 'florist', 'status' => 'active']);
        $partner->users()->create(['name' => 'Nigar', 'phone' => self::PHONE, 'role' => 'owner']);

        $code = $this->code();
        // Asked again at once: wait.
        $this->postJson('/api/v1/partner/auth/code', ['phone' => self::PHONE])->assertStatus(429);
        $this->verify($code === '000000' ? '111111' : '000000')->assertUnprocessable()->assertJsonValidationErrors('code');

        $token = $this->verify($code)->assertOk()->assertJsonPath('data.partner.name', 'Flora')->json('data.token');
        $this->getJson('/api/v1/partner/me', $this->bearer($token))->assertOk()->assertJsonPath('data.user.name', 'Nigar');
        // Used once.
        $this->verify($code)->assertUnprocessable();
        // Lives 90 days, not the panel's 30.
        $this->assertTrue(PersonalAccessToken::query()->first()->expires_at->gt(now()->addDays(89)));

        // A partner's token opens nothing in the panel.
        $this->getJson('/api/v1/admin/me', $this->bearer($token))->assertUnauthorized();
    }

    public function test_a_code_has_six_digits_and_a_number_gets_ten_a_day(): void
    {
        $this->assertMatchesRegularExpression('/^\d{6}$/', $this->code());
        // Ten a day, an hour apart (five an hour is the other limit), then not before tomorrow.
        foreach (range(2, 10) as $_) {
            $this->travel(61)->minutes();
            $this->postJson('/api/v1/partner/auth/code', ['phone' => self::PHONE])->assertStatus(202);
        }
        $this->travel(61)->minutes();
        $this->postJson('/api/v1/partner/auth/code', ['phone' => self::PHONE])->assertStatus(429)
            ->assertJsonPath('errors.phone.0', __('partners.code_too_many_today'));
        $this->travel(15)->hours();
        $this->postJson('/api/v1/partner/auth/code', ['phone' => self::PHONE])->assertStatus(202);
    }

    public function test_wrong_codes_run_out(): void
    {
        $code = $this->code();
        $wrong = $code === '000000' ? '111111' : '000000';
        foreach (range(1, 4) as $_) {
            $this->verify($wrong)->assertJsonPath('errors.code.0', __('partners.code_wrong'));
        }
        $this->verify($wrong)->assertJsonPath('errors.code.0', __('partners.code_attempts'));
        $this->verify($code)->assertUnprocessable();

        $this->travel(2)->minutes();
        $this->verify($this->code())->assertOk();
    }

    public function test_staff_add_block_and_reject(): void
    {
        $this->actingAsStaff(Permission::PartnersView, Permission::PartnersManage);

        $id = $this->postJson('/api/v1/admin/partners', [
            'name' => 'Bahar Market', 'type' => 'shop', 'voen' => '1700000001', 'address' => 'Nərimanov',
            'owner' => ['name' => 'Elvin', 'phone' => self::PHONE, 'locale' => 'ru'],
        ])->assertCreated()->assertJsonPath('data.status', 'active')->assertJsonPath('data.owner.phone', self::PHONE)->json('data.id');
        $this->assertStringContainsString('Bahar Market', $this->sms()->last(self::PHONE));

        $this->postJson('/api/v1/admin/partners', ['name' => 'Dubl', 'type' => 'shop', 'voen' => '1700000001', 'owner' => ['name' => 'X', 'phone' => self::PHONE]])
            ->assertUnprocessable()->assertJsonValidationErrors(['voen', 'owner.phone']);
        $this->getJson('/api/v1/admin/partners?filter[search]=111 22')->assertOk()->assertJsonCount(1, 'data');

        // Signed in on a phone, then blocked: the sign-in ends and no new code is sent.
        $token = $this->verify($this->code())->json('data.token');
        $device = $this->getJson("/api/v1/admin/partners/{$id}/devices")->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.name', 'iPhone')->json('data.0.id');
        // Another partner's address does not sign this one's device out.
        $stranger = Partner::create(['name' => 'Başqa', 'type' => 'shop', 'status' => 'active']);
        $this->deleteJson("/api/v1/admin/partners/{$stranger->id}/devices/{$device}");
        $this->assertSame(1, PersonalAccessToken::query()->count());
        $this->postJson("/api/v1/admin/partners/{$id}/block", [])->assertUnprocessable()->assertJsonValidationErrors('reason');
        $this->postJson("/api/v1/admin/partners/{$id}/block", ['reason' => 'Не платит'])->assertOk()->assertJsonPath('data.status', 'blocked');
        $this->assertSame(0, PersonalAccessToken::query()->count());
        $this->app['auth']->forgetGuards();
        $this->getJson('/api/v1/partner/me', $this->bearer($token))->assertUnauthorized();
        $this->travel(2)->minutes();
        $this->postJson('/api/v1/partner/auth/code', ['phone' => self::PHONE])->assertForbidden();

        $this->actingAsStaff(Permission::PartnersView, Permission::PartnersManage);
        $this->postJson("/api/v1/admin/partners/{$id}/unblock")->assertOk()->assertJsonPath('data.status', 'active');
        // An active partner is not "rejected": blocked instead.
        $this->deleteJson("/api/v1/admin/partners/{$id}")->assertUnprocessable();

        $pending = Partner::create(['name' => 'Ərizə', 'type' => 'events', 'status' => 'pending']);
        $this->deleteJson("/api/v1/admin/partners/{$pending->id}")->assertNoContent();

        // A new phone for the owner: the old sign-ins end.
        $this->patchJson("/api/v1/admin/partners/{$id}", ['owner' => ['name' => 'Elvin', 'phone' => '+994559998877']])->assertOk()->assertJsonPath('data.owner.phone', '+994559998877');
        $this->assertSame(1, PartnerUser::query()->count());
    }

    public function test_partners_need_permission_and_staff_tokens_stay_out(): void
    {
        $this->actingAsStaff(Permission::PartnersView);
        $this->getJson('/api/v1/admin/partners')->assertOk();
        $this->postJson('/api/v1/admin/partners', ['name' => 'X'])->assertForbidden();
        // A staff member is not a partner.
        $this->getJson('/api/v1/partner/me')->assertUnauthorized();
    }

    public function test_a_partner_signs_out_of_this_device_only(): void
    {
        $partner = Partner::create(['name' => 'Flora', 'type' => 'florist', 'status' => 'active']);
        $partner->users()->create(['name' => 'Nigar', 'phone' => self::PHONE, 'role' => 'owner']);
        $phone = $this->verify($this->code())->json('data.token');
        $this->travel(2)->minutes();
        $tablet = $this->verify($this->code())->json('data.token');

        $this->postJson('/api/v1/partner/auth/logout', [], $this->bearer($phone))->assertNoContent();
        $this->app['auth']->forgetGuards();
        $this->getJson('/api/v1/partner/me', $this->bearer($phone))->assertUnauthorized();
        $this->app['auth']->forgetGuards();
        $this->getJson('/api/v1/partner/me', $this->bearer($tablet))->assertOk();
    }

    public function test_the_partner_forms_choose_from_active_partners_groups_and_people(): void
    {
        PriceGroup::create(['name' => 'Opt 10%', 'discount_percent' => 10, 'is_default' => true]);
        $active = Partner::create(['name' => 'Gül Evi', 'type' => 'shop', 'status' => 'active', 'voen' => '1700000001']);
        $active->users()->create(['name' => 'Rauf', 'phone' => self::PHONE, 'role' => 'owner']);
        $blocked = Partner::create(['name' => 'Gül Bağı', 'type' => 'shop', 'status' => 'blocked']);
        User::factory()->inactive()->create(['name' => 'Gone']);

        $this->actingAsStaff(Permission::PartnersView);
        $options = $this->getJson('/api/v1/admin/partners/options')->assertOk()->json('data');
        $this->assertNotContains('Gone', array_column($options['managers'], 'name'));
        $this->assertSame(['Opt 10%'], array_column($options['price_groups'], 'name'));

        // The order form: active partners only, found by name, VÖEN or phone; an order's own partner by its id.
        $this->actingAsStaff(Permission::OrdersView);
        $this->getJson('/api/v1/admin/orders/partners?search=Gül')->assertOk()->assertJsonPath('data.*.id', [$active->id]);
        $this->getJson('/api/v1/admin/orders/partners?search=1700000001')->assertJsonPath('data.*.id', [$active->id]);
        $this->getJson('/api/v1/admin/orders/partners?search=111 22')->assertJsonPath('data.*.id', [$active->id]);
        $this->getJson("/api/v1/admin/orders/partners?ids={$blocked->id}")->assertJsonPath('data.*.id', [$blocked->id]);
        // "%" is a character, not "anything".
        $this->getJson('/api/v1/admin/orders/partners?search=%25')->assertJsonCount(0, 'data');
    }

    public function test_a_price_group_is_changed_and_one_stays_the_default(): void
    {
        $this->actingAsStaff(Permission::PartnersView, Permission::PartnersManage);
        $base = PriceGroup::create(['name' => 'Opt 10%', 'discount_percent' => 10, 'is_default' => true]);
        $vip = PriceGroup::create(['name' => 'VIP', 'discount_percent' => 20]);

        $this->patchJson("/api/v1/admin/price-groups/{$vip->id}", ['discount_percent' => 95])->assertJsonValidationErrors('discount_percent');
        $this->patchJson("/api/v1/admin/price-groups/{$vip->id}", ['name' => 'Opt 10%'])->assertJsonValidationErrors('name');
        $this->patchJson("/api/v1/admin/price-groups/{$vip->id}", ['discount_percent' => 25, 'is_default' => true])->assertOk();
        $this->assertSame(25, $vip->fresh()->discount_percent);
        $this->assertTrue($vip->fresh()->is_default);
        $this->assertFalse($base->fresh()->is_default);
    }
}
