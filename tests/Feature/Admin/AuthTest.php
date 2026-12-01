<?php

namespace Tests\Feature\Admin;

use App\Models\User;
use App\Notifications\ResetPasswordNotification;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Password;
use Tests\TestCase;

class AuthTest extends TestCase
{
    use RefreshDatabase;

    public function test_staff_member_signs_in_and_gets_token_with_permissions(): void
    {
        $user = User::factory()->create(['email' => 'florist@example.az']);

        $response = $this->postJson('/api/v1/admin/auth/login', [
            'email' => ' Florist@Example.az ',
            'password' => 'password1',
            'device_name' => 'Chrome',
        ]);

        $response->assertOk()
            ->assertJsonPath('data.user.id', $user->id)
            ->assertJsonPath('data.user.permissions', [])
            ->assertJsonStructure(['data' => ['token', 'expires_at']]);

        $this->assertNotNull($user->fresh()->last_login_at);
        $this->withToken($response->json('data.token'))->getJson('/api/v1/admin/me')->assertOk();
    }

    public function test_wrong_password_and_unknown_email_get_same_answer(): void
    {
        User::factory()->create(['email' => 'a@example.az']);

        $wrong = $this->postJson('/api/v1/admin/auth/login', ['email' => 'a@example.az', 'password' => 'nope1234']);
        $unknown = $this->postJson('/api/v1/admin/auth/login', ['email' => 'b@example.az', 'password' => 'nope1234']);

        $wrong->assertStatus(422);
        $this->assertSame($wrong->json('errors'), $unknown->json('errors'));
    }

    public function test_sixth_wrong_attempt_is_locked(): void
    {
        User::factory()->create(['email' => 'a@example.az']);

        for ($i = 0; $i < 5; $i++) {
            $this->postJson('/api/v1/admin/auth/login', ['email' => 'a@example.az', 'password' => 'wrong123'])->assertStatus(422);
        }

        $this->postJson('/api/v1/admin/auth/login', ['email' => 'a@example.az', 'password' => 'password1'])->assertStatus(429);
    }

    public function test_inactive_staff_member_cannot_sign_in(): void
    {
        User::factory()->inactive()->create(['email' => 'a@example.az']);

        $this->postJson('/api/v1/admin/auth/login', ['email' => 'a@example.az', 'password' => 'password1'])
            ->assertStatus(422)
            ->assertJsonPath('errors.email.0', __('auth.inactive', [], 'ru'));
    }

    public function test_token_of_deactivated_person_stops_working(): void
    {
        $user = User::factory()->create();
        $token = $user->createToken('web')->plainTextToken;
        $user->forceFill(['is_active' => false])->saveQuietly();

        $this->withToken($token)->getJson('/api/v1/admin/me')->assertUnauthorized();
    }

    public function test_logout_revokes_only_this_token(): void
    {
        $user = User::factory()->create();
        $first = $user->createToken('a')->plainTextToken;
        $user->createToken('b');

        $this->withToken($first)->postJson('/api/v1/admin/auth/logout')->assertNoContent();

        $this->assertSame(1, $user->tokens()->count());
    }

    public function test_sessions_are_listed_and_one_can_be_closed(): void
    {
        $user = User::factory()->create();
        $current = $user->createToken('Chrome')->plainTextToken;
        $other = $user->createToken('Safari');

        $this->withToken($current)->getJson('/api/v1/admin/me/sessions')
            ->assertOk()
            ->assertJsonCount(2, 'data');

        $this->withToken($current)->deleteJson('/api/v1/admin/me/sessions/'.$other->accessToken->id)->assertNoContent();
        $this->assertSame(1, $user->tokens()->count());
    }

    public function test_cannot_close_someone_elses_session(): void
    {
        $user = User::factory()->create();
        $foreign = User::factory()->create()->createToken('x');

        $this->withToken($user->createToken('a')->plainTextToken)
            ->deleteJson('/api/v1/admin/me/sessions/'.$foreign->accessToken->id)
            ->assertNotFound();
    }

    public function test_profile_update_changes_interface_language(): void
    {
        $user = User::factory()->create();
        $token = $user->createToken('a')->plainTextToken;

        $this->withToken($token)->patchJson('/api/v1/admin/me', ['locale' => 'az', 'name' => 'Aysel'])
            ->assertOk()
            ->assertJsonPath('data.locale', 'az');

        $this->withToken($token)->patchJson('/api/v1/admin/me', ['locale' => 'en'])
            ->assertStatus(422)
            ->assertJsonPath('errors.locale.0', __('validation.enum', [], 'az'));
    }

    public function test_password_change_signs_out_other_devices(): void
    {
        $user = User::factory()->create();
        $current = $user->createToken('a')->plainTextToken;
        $user->createToken('b');

        $this->withToken($current)->putJson('/api/v1/admin/me/password', [
            'current_password' => 'password1',
            'password' => 'newpass123',
            'password_confirmation' => 'newpass123',
        ])->assertNoContent();

        $this->assertSame(1, $user->tokens()->count());
        $this->postJson('/api/v1/admin/auth/login', ['email' => $user->email, 'password' => 'newpass123'])->assertOk();
    }

    public function test_password_change_needs_current_password(): void
    {
        $user = User::factory()->create();

        $this->withToken($user->createToken('a')->plainTextToken)->putJson('/api/v1/admin/me/password', [
            'current_password' => 'wrong',
            'password' => 'newpass123',
            'password_confirmation' => 'newpass123',
        ])->assertStatus(422)->assertJsonValidationErrors('current_password');
    }

    public function test_forgot_password_sends_link_and_hides_unknown_emails(): void
    {
        Notification::fake();
        $user = User::factory()->create(['email' => 'a@example.az']);

        $known = $this->postJson('/api/v1/admin/auth/forgot-password', ['email' => 'a@example.az'])->assertOk();
        $unknown = $this->postJson('/api/v1/admin/auth/forgot-password', ['email' => 'nobody@example.az'])->assertOk();

        $this->assertSame($known->json('message'), $unknown->json('message'));
        Notification::assertSentTo($user, ResetPasswordNotification::class, function ($notification) use ($user) {
            $mail = $notification->toMail($user);

            return str_starts_with($mail->actionUrl, config('app.admin_url').'/reset-password?token=');
        });
    }

    public function test_reset_password_sets_new_one_and_signs_out_everywhere(): void
    {
        $user = User::factory()->create();
        $user->createToken('a');
        $token = Password::createToken($user);

        $this->postJson('/api/v1/admin/auth/reset-password', [
            'token' => $token,
            'email' => $user->email,
            'password' => 'brandnew1',
            'password_confirmation' => 'brandnew1',
        ])->assertOk();

        $this->assertSame(0, $user->tokens()->count());
        $this->postJson('/api/v1/admin/auth/login', ['email' => $user->email, 'password' => 'brandnew1'])->assertOk();
    }

    public function test_reset_with_bad_token_fails(): void
    {
        $user = User::factory()->create();

        $this->postJson('/api/v1/admin/auth/reset-password', [
            'token' => 'bad',
            'email' => $user->email,
            'password' => 'brandnew1',
            'password_confirmation' => 'brandnew1',
        ])->assertStatus(422)->assertJsonValidationErrors('email');
    }

    public function test_guest_cannot_reach_panel(): void
    {
        $this->getJson('/api/v1/admin/me')->assertUnauthorized();
        $this->getJson('/api/v1/admin/users')->assertUnauthorized();
    }
}
