<?php

namespace Tests\Feature\Admin;

use App\Actions\Users\InviteUserAction;
use App\Enums\Permission;
use App\Models\User;
use App\Notifications\InvitationNotification;
use App\Notifications\ResetPasswordNotification;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Notifications\SendQueuedNotifications;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Queue;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class InvitationTest extends TestCase
{
    use RefreshDatabase;

    /** @return array{token: string, email: string} */
    private function linkOf(User $user): array
    {
        parse_str((string) parse_url((string) $user->fresh()->inviteUrl(), PHP_URL_FRAGMENT), $query);

        return $query;
    }

    public function test_a_new_member_is_invited_by_email_from_the_queue(): void
    {
        Queue::fake();
        $this->actingAsStaff(Permission::UsersCreate)->update(['name' => 'Owner']);

        $this->postJson('/api/v1/admin/users', ['name' => 'Leyla', 'email' => 'leyla@example.az', 'locale' => 'az'])
            ->assertCreated()
            ->assertJsonPath('data.invitation.expires_at', fn ($at) => $at !== null)
            ->assertJsonPath('data.email_verified_at', null);

        $leyla = User::where('email', 'leyla@example.az')->first();
        $this->assertNull($leyla->password);
        Queue::assertPushed(SendQueuedNotifications::class, fn ($job) => $job->notification instanceof InvitationNotification);
    }

    public function test_the_email_has_the_link_in_the_persons_language(): void
    {
        Notification::fake();
        $this->actingAsStaff(Permission::UsersCreate)->update(['name' => 'Owner']);

        $this->postJson('/api/v1/admin/users', ['name' => 'Leyla', 'email' => 'leyla@example.az', 'locale' => 'az'])->assertCreated();
        $leyla = User::where('email', 'leyla@example.az')->first();

        Notification::assertSentTo($leyla, InvitationNotification::class, function (InvitationNotification $notification) use ($leyla) {
            $mail = $notification->toMail($leyla->fresh());

            return $notification->locale($leyla) === 'az'
                && $notification->invitedBy === 'Owner'
                && $mail->actionUrl === $leyla->fresh()->inviteUrl()
                && str_starts_with($mail->actionUrl, config('app.admin_url').'/invite#token=');
        });
    }

    public function test_an_invited_member_cannot_sign_in_until_they_set_a_password(): void
    {
        $user = User::factory()->invited()->create(['email' => 'new@example.az']);

        $this->postJson('/api/v1/admin/auth/login', ['email' => 'new@example.az', 'password' => ''])->assertStatus(422);
        $this->postJson('/api/v1/admin/auth/login', ['email' => 'new@example.az', 'password' => 'anything1'])
            ->assertStatus(422)->assertJsonValidationErrors('email');
        $this->assertNull($user->fresh()->last_login_at);
    }

    public function test_accepting_sets_the_password_confirms_the_email_and_signs_in(): void
    {
        $user = User::factory()->invited()->create(['name' => 'Leyla']);
        $link = $this->linkOf($user);

        $this->postJson('/api/v1/admin/auth/invitation/check', $link)->assertOk()->assertJsonPath('data.name', 'Leyla');

        $bearer = $this->postJson('/api/v1/admin/auth/invitation', [...$link, 'password' => 'mypass123', 'password_confirmation' => 'mypass123'])
            ->assertOk()->assertJsonPath('data.user.name', 'Leyla')->json('data.token');

        $user->refresh();
        $this->assertNotNull($user->email_verified_at);
        $this->assertNotNull($user->last_login_at);
        $this->assertNull($user->invite_token);
        $this->withToken($bearer)->getJson('/api/v1/admin/me')->assertOk();
        $this->postJson('/api/v1/admin/auth/login', ['email' => $user->email, 'password' => 'mypass123'])->assertOk();

        // The link is spent.
        $this->postJson('/api/v1/admin/auth/invitation/check', $link)->assertStatus(422)->assertJsonValidationErrors('token');
    }

    public function test_a_wrong_expired_or_switched_off_link_does_not_work(): void
    {
        $user = User::factory()->invited()->create();
        $link = $this->linkOf($user);
        $accept = fn (array $link) => $this->postJson('/api/v1/admin/auth/invitation', ['password' => 'mypass123', 'password_confirmation' => 'mypass123', ...$link]);

        $accept([...$link, 'token' => 'wrong'])->assertStatus(422)->assertJsonValidationErrors('token');
        $accept([...$link, 'email' => 'other@example.az'])->assertStatus(422)->assertJsonValidationErrors('token');
        $accept([...$link, 'password_confirmation' => 'other1234'])->assertStatus(422)->assertJsonValidationErrors('password');

        $user->update(['is_active' => false]);
        $accept($link)->assertStatus(422)->assertJsonValidationErrors('token');

        $user->update(['is_active' => true]);
        $this->travel(User::INVITE_DAYS)->days();
        $this->travel(1)->minutes();
        $accept($link)->assertStatus(422)->assertJsonValidationErrors('token');
        $this->assertNull($user->fresh()->password);
    }

    public function test_resending_makes_a_new_link_and_the_old_one_stops(): void
    {
        Notification::fake();
        $this->actingAsStaff(Permission::UsersUpdate);
        $user = User::factory()->invited()->create();
        $old = $this->linkOf($user);

        $this->postJson("/api/v1/admin/users/{$user->id}/invitation")->assertOk();

        Notification::assertSentToTimes($user, InvitationNotification::class, 1);
        $this->assertNotSame($old['token'], $this->linkOf($user)['token']);
        $this->postJson('/api/v1/admin/auth/invitation/check', $old)->assertStatus(422);
    }

    public function test_the_link_can_be_copied_and_matches_the_emailed_one(): void
    {
        Notification::fake();
        $this->actingAsStaff(Permission::UsersUpdate);
        $user = User::factory()->invited()->create();
        $url = $user->inviteUrl();

        $this->postJson("/api/v1/admin/users/{$user->id}/invitation-link")->assertOk()->assertJsonPath('data.url', $url);
        Notification::assertNothingSent();

        // Expired: a new one, still not emailed.
        $this->travel(User::INVITE_DAYS + 1)->days();
        $fresh = $this->postJson("/api/v1/admin/users/{$user->id}/invitation-link")->assertOk()->json('data.url');
        $this->assertNotSame($url, $fresh);
        Notification::assertNothingSent();
    }

    public function test_copying_or_resending_needs_the_right_to_change_the_person(): void
    {
        $user = User::factory()->invited()->create();

        $this->actingAsStaff(Permission::UsersView);
        $this->postJson("/api/v1/admin/users/{$user->id}/invitation-link")->assertForbidden();
        $this->postJson("/api/v1/admin/users/{$user->id}/invitation")->assertForbidden();

        $this->actingAsStaff(Permission::UsersUpdate);
        $boss = User::factory()->superAdmin()->invited()->create();
        $this->postJson("/api/v1/admin/users/{$boss->id}/invitation-link")->assertForbidden();
    }

    public function test_someone_who_joined_gets_no_invitation_but_a_reset_link(): void
    {
        Notification::fake();
        $this->actingAsStaff(Permission::UsersUpdate);
        $joined = User::factory()->create();
        $invited = User::factory()->invited()->create();

        $this->postJson("/api/v1/admin/users/{$joined->id}/invitation")->assertStatus(422);
        $this->postJson("/api/v1/admin/users/{$invited->id}/password-reset")->assertStatus(422);

        $this->postJson("/api/v1/admin/users/{$joined->id}/password-reset")->assertOk();
        Notification::assertSentTo($joined, ResetPasswordNotification::class);
    }

    public function test_the_email_is_never_changed(): void
    {
        Notification::fake();
        $this->actingAsSuperAdmin();
        $invited = User::factory()->invited()->create(['email' => 'typo@example.az']);
        $joined = User::factory()->create(['email' => 'joined@example.az']);

        foreach ([$invited, $joined] as $user) {
            $this->patchJson("/api/v1/admin/users/{$user->id}", ['email' => 'other@example.az'])
                ->assertStatus(422)->assertJsonValidationErrors('email');
        }

        $this->assertSame('typo@example.az', $invited->fresh()->email);
        $this->assertSame('joined@example.az', $joined->fresh()->email);
        Notification::assertNothingSent();

        // Nor by the person themselves.
        Sanctum::actingAs($joined->fresh());
        $this->patchJson('/api/v1/admin/me', ['email' => 'other@example.az'])->assertOk();
        $this->assertSame('joined@example.az', $joined->fresh()->email);
    }

    public function test_forgot_password_of_someone_not_joined_sends_the_invitation_again(): void
    {
        Notification::fake();
        $user = User::factory()->invited()->create(['email' => 'new@example.az', 'invited_at' => now()->subDays(8)]);

        $this->postJson('/api/v1/admin/auth/forgot-password', ['email' => 'new@example.az'])->assertOk();
        $this->postJson('/api/v1/admin/auth/forgot-password', ['email' => 'new@example.az'])->assertOk();

        Notification::assertSentToTimes($user, InvitationNotification::class, 1);
        Notification::assertNotSentTo($user, ResetPasswordNotification::class);
        $this->postJson('/api/v1/admin/auth/invitation/check', $this->linkOf($user))->assertOk();
    }

    public function test_forgot_password_does_not_spoil_a_working_link_someone_copied(): void
    {
        Notification::fake();
        $user = User::factory()->invited()->create(['email' => 'new@example.az']);
        $copied = $this->linkOf($user);

        $this->postJson('/api/v1/admin/auth/forgot-password', ['email' => 'new@example.az'])->assertOk();

        Notification::assertSentTo($user, InvitationNotification::class);
        $this->postJson('/api/v1/admin/auth/invitation/check', $copied)->assertOk();
    }

    public function test_the_queued_email_carries_no_link_and_is_dropped_once_joined(): void
    {
        $user = User::factory()->invited()->create();
        $notification = new InvitationNotification('Owner');

        $this->assertStringNotContainsString((string) $user->inviteToken(), serialize($notification));
        $this->assertTrue($notification->shouldSend($user, 'mail'));

        $user->forceFill(['password' => 'mypass123', 'invite_token' => null])->save();
        $this->assertFalse($notification->shouldSend($user->fresh(), 'mail'));
    }

    public function test_the_link_is_in_the_fragment_never_sent_to_a_server(): void
    {
        $user = User::factory()->invited()->create();

        $this->assertNull(parse_url((string) $user->inviteUrl(), PHP_URL_QUERY));
        $this->assertStringContainsString('#token=', (string) $user->inviteUrl());
    }

    public function test_a_switched_off_member_gets_no_invitation_and_no_link(): void
    {
        Notification::fake();
        $this->actingAsStaff(Permission::UsersCreate, Permission::UsersUpdate);

        $this->postJson('/api/v1/admin/users', ['name' => 'Off', 'email' => 'off@example.az', 'is_active' => false])->assertCreated();
        $off = User::where('email', 'off@example.az')->first();
        Notification::assertNothingSent();

        $this->postJson("/api/v1/admin/users/{$off->id}/invitation")->assertStatus(422);
        $this->postJson("/api/v1/admin/users/{$off->id}/invitation-link")->assertStatus(422);

        // Switched on: now the invitation goes out.
        $this->patchJson("/api/v1/admin/users/{$off->id}", ['is_active' => true])->assertOk();
        Notification::assertSentTo($off, InvitationNotification::class);
    }

    public function test_resending_is_at_most_once_a_minute(): void
    {
        Notification::fake();
        $this->actingAsStaff(Permission::UsersUpdate);
        $user = User::factory()->invited()->create();

        $this->postJson("/api/v1/admin/users/{$user->id}/invitation")->assertOk();
        $this->postJson("/api/v1/admin/users/{$user->id}/invitation")->assertStatus(429);
        Notification::assertSentToTimes($user, InvitationNotification::class, 1);
    }

    public function test_copying_the_link_is_written_to_the_log(): void
    {
        $actor = $this->actingAsStaff(Permission::UsersUpdate);
        $user = User::factory()->invited()->create();

        $this->postJson("/api/v1/admin/users/{$user->id}/invitation-link")->assertOk();

        $this->assertDatabaseHas('activity_log', [
            'event' => 'invite_link', 'subject_id' => $user->id, 'causer_id' => $actor->id,
        ]);
    }

    public function test_an_unreadable_token_is_just_an_invalid_link(): void
    {
        $user = User::factory()->invited()->create();
        $link = $this->linkOf($user);
        DB::table('users')->where('id', $user->id)->update(['invite_token' => 'garbage']);

        $this->postJson('/api/v1/admin/auth/invitation/check', $link)->assertStatus(422)->assertJsonValidationErrors('token');
    }

    public function test_list_shows_who_has_not_joined(): void
    {
        $this->actingAsStaff(Permission::UsersView);
        User::factory()->invited()->create(['name' => 'Invited']);

        $this->getJson('/api/v1/admin/users?filter[invited]=1')
            ->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.name', 'Invited');
    }

    public function test_a_deleted_invitees_link_does_not_come_back_with_a_restore(): void
    {
        $invitee = User::factory()->invited()->create();
        app(InviteUserAction::class)->handle($invitee, send: false);
        $this->assertNotNull($invitee->fresh()->inviteUrl());

        $this->actingAsSuperAdmin();
        $this->deleteJson('/api/v1/admin/users/'.$invitee->id)->assertNoContent();
        $this->postJson('/api/v1/admin/users/'.$invitee->id.'/restore')->assertOk()->assertJsonPath('data.invitation.expires_at', null);
        $this->assertNull($invitee->fresh()->inviteUrl());
    }
}
