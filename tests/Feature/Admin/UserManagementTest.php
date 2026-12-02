<?php

namespace Tests\Feature\Admin;

use App\Enums\Permission;
use App\Models\Role;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class UserManagementTest extends TestCase
{
    use RefreshDatabase;

    public function test_without_permission_list_is_forbidden(): void
    {
        $this->actingAsStaff(Permission::RolesView);

        $this->getJson('/api/v1/admin/users')->assertForbidden();
    }

    public function test_list_filters_and_sorts(): void
    {
        $this->actingAsStaff(Permission::UsersView)->update(['name' => 'Admin']);
        $role = Role::create(['name' => 'Флорист', 'guard_name' => 'web']);
        User::factory()->create(['name' => 'Aysel Florist'])->assignRole($role);
        User::factory()->create(['name' => 'Bahram Courier']);
        User::factory()->inactive()->create(['name' => 'Cavid Old']);

        $this->getJson('/api/v1/admin/users?filter[search]=florist')
            ->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.name', 'Aysel Florist');

        $this->getJson('/api/v1/admin/users?filter[role]='.$role->id)
            ->assertJsonCount(1, 'data')->assertJsonPath('data.0.roles.0.name', 'Флорист');

        $this->getJson('/api/v1/admin/users?filter[is_active]=0')
            ->assertJsonCount(1, 'data')->assertJsonPath('data.0.name', 'Cavid Old');

        $names = collect($this->getJson('/api/v1/admin/users?sort=-name&per_page=2')->assertJsonPath('meta.per_page', 2)->json('data'))->pluck('name');
        $this->assertSame(['Cavid Old', 'Bahram Courier'], $names->all());
    }

    public function test_unknown_filter_is_rejected(): void
    {
        $this->actingAsStaff(Permission::UsersView);

        $this->getJson('/api/v1/admin/users?filter[password]=x')->assertStatus(400);
    }

    public function test_create_user_with_roles(): void
    {
        $this->actingAsStaff(Permission::UsersCreate);
        $role = Role::create(['name' => 'Менеджер', 'guard_name' => 'web']);

        $this->postJson('/api/v1/admin/users', [
            'name' => 'Leyla',
            'email' => 'Leyla@Example.az',
            'locale' => 'az',
            'roles' => [$role->id],
        ])->assertCreated()
            ->assertJsonPath('data.email', 'leyla@example.az')
            ->assertJsonPath('data.roles.0.id', $role->id);

        $this->assertTrue(User::where('email', 'leyla@example.az')->first()->hasRole('Менеджер'));
    }

    public function test_create_validates_unique_email_and_takes_no_password(): void
    {
        $this->actingAsStaff(Permission::UsersCreate);
        User::factory()->create(['email' => 'taken@example.az']);

        $this->postJson('/api/v1/admin/users', ['name' => 'X', 'email' => 'taken@example.az', 'password' => 'secret123'])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['email', 'password']);
    }

    public function test_only_super_admin_grants_full_access(): void
    {
        $this->actingAsStaff(Permission::UsersCreate);

        $this->postJson('/api/v1/admin/users', [
            'name' => 'X', 'email' => 'x@example.az', 'is_super_admin' => true,
        ])->assertStatus(422)->assertJsonValidationErrors('is_super_admin');

        $this->actingAsSuperAdmin();
        $this->postJson('/api/v1/admin/users', [
            'name' => 'X', 'email' => 'x@example.az', 'is_super_admin' => true,
        ])->assertCreated()->assertJsonPath('data.is_super_admin', true);
    }

    public function test_last_super_admin_keeps_full_access(): void
    {
        $owner = $this->actingAsSuperAdmin();

        $this->patchJson('/api/v1/admin/users/'.$owner->id, ['is_super_admin' => false])
            ->assertStatus(422)->assertJsonValidationErrors('is_super_admin');
    }

    public function test_deactivating_signs_person_out_and_self_cannot_be_deactivated(): void
    {
        $actor = $this->actingAsStaff(Permission::UsersUpdate);
        $user = User::factory()->create();
        $user->createToken('a');

        $this->patchJson('/api/v1/admin/users/'.$user->id, ['is_active' => false])->assertOk();
        $this->assertSame(0, $user->tokens()->count());

        $this->patchJson('/api/v1/admin/users/'.$actor->id, ['is_active' => false])
            ->assertStatus(422)->assertJsonValidationErrors('is_active');
    }

    public function test_patch_changes_only_sent_fields_and_never_the_password(): void
    {
        $this->actingAsStaff(Permission::UsersUpdate);
        $user = User::factory()->create(['name' => 'Old', 'phone' => '+994501112233']);
        $user->createToken('a');

        $this->patchJson('/api/v1/admin/users/'.$user->id, ['name' => 'New'])->assertOk()
            ->assertJsonPath('data.phone', '+994501112233');
        $this->assertSame(1, $user->tokens()->count());

        $this->patchJson('/api/v1/admin/users/'.$user->id, ['password' => 'another12'])
            ->assertStatus(422)->assertJsonValidationErrors('password');
        $this->assertTrue(Hash::check('password1', $user->fresh()->password));
    }

    public function test_the_telegram_account_is_kept_once_per_person(): void
    {
        $this->actingAsStaff(Permission::UsersView, Permission::UsersUpdate);
        $leyla = User::factory()->create();
        $other = User::factory()->create(['telegram_id' => 777]);

        $this->patchJson("/api/v1/admin/users/{$leyla->id}", ['telegram_id' => 123456789])->assertOk()->assertJsonPath('data.telegram_id', 123456789);
        $this->patchJson("/api/v1/admin/users/{$leyla->id}", ['telegram_id' => 777])->assertUnprocessable()->assertJsonValidationErrors('telegram_id');
        $this->patchJson("/api/v1/admin/users/{$leyla->id}", ['telegram_id' => 'abc'])->assertUnprocessable()->assertJsonValidationErrors('telegram_id');
        $this->patchJson("/api/v1/admin/users/{$leyla->id}", ['telegram_id' => null])->assertOk()->assertJsonPath('data.telegram_id', null);
        $this->assertSame(777, $other->fresh()->telegram_id);
    }

    public function test_delete_to_trash_and_restore(): void
    {
        $actor = $this->actingAsStaff(Permission::UsersDelete, Permission::UsersView);
        $user = User::factory()->create();

        $this->deleteJson('/api/v1/admin/users/'.$user->id)->assertNoContent();
        $this->assertSoftDeleted($user);
        $this->getJson('/api/v1/admin/users?filter[trashed]=only')->assertJsonCount(1, 'data');

        $this->postJson('/api/v1/admin/users/'.$user->id.'/restore')->assertOk();
        $this->assertNotSoftDeleted($user);

        $this->deleteJson('/api/v1/admin/users/'.$actor->id)->assertStatus(422);
    }

    public function test_changes_are_written_to_activity_log(): void
    {
        $actor = $this->actingAsStaff(Permission::UsersUpdate, Permission::ActivityView);
        $user = User::factory()->create(['name' => 'Old']);

        $this->patchJson('/api/v1/admin/users/'.$user->id, ['name' => 'New'])->assertOk();

        $this->getJson('/api/v1/admin/activity?filter[subject_type]=user&filter[subject_id]='.$user->id.'&filter[event]=updated')
            ->assertOk()
            ->assertJsonPath('data.0.causer.id', $actor->id)
            ->assertJsonPath('data.0.changes.attributes.name', 'New')
            ->assertJsonPath('data.0.changes.old.name', 'Old');
    }

    public function test_super_admin_passes_every_check(): void
    {
        Sanctum::actingAs(User::factory()->superAdmin()->create());

        $this->getJson('/api/v1/admin/users')->assertOk();
        $this->getJson('/api/v1/admin/roles')->assertOk();
        $this->getJson('/api/v1/admin/activity')->assertOk();
    }

    public function test_without_full_access_a_super_admin_cannot_be_changed_or_deleted(): void
    {
        $owner = User::factory()->superAdmin()->create();
        $this->actingAsStaff(Permission::UsersUpdate, Permission::UsersDelete);

        $this->patchJson("/api/v1/admin/users/{$owner->id}", ['name' => 'Takeover'])->assertForbidden();
        $this->postJson("/api/v1/admin/users/{$owner->id}/password-reset")->assertForbidden();
        $this->deleteJson("/api/v1/admin/users/{$owner->id}")->assertForbidden();
        $this->assertNotSoftDeleted($owner);
    }

    public function test_without_full_access_nobody_changes_their_own_roles(): void
    {
        $boss = Role::create(['name' => 'Директор', 'guard_name' => 'web']);
        $manager = $this->actingAsStaff(Permission::UsersUpdate);
        $own = $manager->roles->pluck('id')->all();

        $this->patchJson("/api/v1/admin/users/{$manager->id}", ['roles' => [...$own, $boss->id]])
            ->assertUnprocessable()->assertJsonValidationErrors('roles');
        // Sending the same roles back (the profile form does) is not a change.
        $this->patchJson("/api/v1/admin/users/{$manager->id}", ['name' => 'Manager', 'roles' => $own])->assertOk();
    }

    public function test_phone_must_be_azerbaijani_e164(): void
    {
        $this->actingAsSuperAdmin();
        $user = User::factory()->create();

        $this->patchJson("/api/v1/admin/users/{$user->id}", ['phone' => '050 123 45 67'])
            ->assertUnprocessable()->assertJsonValidationErrors('phone');
        $this->patchJson("/api/v1/admin/users/{$user->id}", ['phone' => '+994501234567'])->assertOk();
        $this->patchJson("/api/v1/admin/users/{$user->id}", ['phone' => null])->assertOk()->assertJsonPath('data.phone', null);
    }

    public function test_nobody_gives_roles_or_takes_over_people_above_them(): void
    {
        $actor = $this->actingAsStaff(Permission::UsersCreate, Permission::UsersUpdate, Permission::UsersDelete, Permission::OrdersView);
        $courier = Role::create(['name' => 'Курьер', 'guard_name' => 'web']);
        $courier->syncPermissions(['orders.view']);
        $manager = Role::create(['name' => 'Управляющий', 'guard_name' => 'web']);
        $manager->syncPermissions(['orders.view', 'roles.update']);

        $new = fn (array $roles) => ['name' => 'Новый', 'email' => uniqid().'@example.az', 'roles' => $roles];
        $this->postJson('/api/v1/admin/users', $new([$manager->id]))->assertJsonValidationErrors('roles');
        $this->postJson('/api/v1/admin/users', $new([$courier->id]))->assertCreated();

        // Someone with more permissions: neither their details, nor a reset link, nor their roles, nor deleting them.
        $boss = User::factory()->create();
        $boss->assignRole($manager);
        $this->patchJson("/api/v1/admin/users/{$boss->id}", ['name' => 'Mine'])->assertForbidden();
        $this->postJson("/api/v1/admin/users/{$boss->id}/password-reset")->assertForbidden();
        $this->patchJson("/api/v1/admin/users/{$boss->id}", ['roles' => [$courier->id]])->assertForbidden();
        $this->deleteJson("/api/v1/admin/users/{$boss->id}")->assertForbidden();
        $this->assertTrue(Hash::check('password1', $boss->fresh()->password));
        $this->assertSame([$manager->id], $boss->fresh()->roles->pluck('id')->all());
        $this->assertNotNull($actor->fresh());
    }

    public function test_a_staff_member_is_shown_without_any_secret(): void
    {
        $this->actingAsStaff(Permission::UsersView);
        $user = User::factory()->invited()->create(['name' => 'Leyla']);
        $user->forceFill(['invite_token' => 'secret-token-value', 'invited_at' => now(), 'remember_token' => 'remember-me'])->saveQuietly();

        $response = $this->getJson("/api/v1/admin/users/{$user->id}")->assertOk()->assertJsonPath('data.name', 'Leyla')
            ->assertJsonPath('data.invitation.sent_at', fn ($at) => $at !== null);
        foreach (['password', 'invite_token', 'remember_token'] as $field) {
            $response->assertJsonMissingPath("data.{$field}");
        }
        $this->assertStringNotContainsString('secret-token-value', $response->getContent());
        $this->assertStringNotContainsString('remember-me', $response->getContent());
    }
}
