<?php

namespace Tests\Feature\Admin;

use App\Enums\Permission;
use App\Models\Role;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class RoleManagementTest extends TestCase
{
    use RefreshDatabase;

    public function test_permissions_are_grouped_with_labels_in_request_language(): void
    {
        $this->actingAsStaff(Permission::RolesView)->update(['locale' => 'az']);

        $this->getJson('/api/v1/admin/permissions')
            ->assertOk()
            ->assertJsonPath('data.1.group', 'users')
            ->assertJsonPath('data.1.label', 'Əməkdaşlar')
            ->assertJsonPath('data.1.permissions.0.name', 'users.view');
    }

    public function test_create_role_from_permissions(): void
    {
        $this->actingAsStaff(Permission::RolesCreate, Permission::UsersView, Permission::ActivityView);

        $this->postJson('/api/v1/admin/roles', [
            'name' => 'Контент-менеджер',
            'description' => 'Каталог и SEO',
            'permissions' => ['users.view', 'activity.view'],
        ])->assertCreated()
            ->assertJsonPath('data.name', 'Контент-менеджер')
            ->assertJsonPath('data.users_count', 0)
            ->assertJsonPath('data.permissions', ['users.view', 'activity.view']);
    }

    public function test_unknown_permission_and_duplicate_name_are_rejected(): void
    {
        $this->actingAsStaff(Permission::RolesCreate);
        Role::create(['name' => 'Менеджер', 'guard_name' => 'web']);

        $this->postJson('/api/v1/admin/roles', ['name' => 'Менеджер', 'permissions' => ['orders.fly']])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['name', 'permissions.0']);
    }

    public function test_changing_role_permissions_takes_effect_on_next_request(): void
    {
        $actor = $this->actingAsStaff(Permission::RolesUpdate, Permission::UsersView);
        $role = Role::create(['name' => 'Флорист', 'guard_name' => 'web']);
        $florist = User::factory()->create();
        $florist->assignRole($role);
        $token = $florist->createToken('a')->plainTextToken;

        $this->patchJson('/api/v1/admin/roles/'.$role->id, ['permissions' => ['users.view']])->assertOk();

        $this->app['auth']->forgetGuards();
        $this->withToken($token)->getJson('/api/v1/admin/me')->assertJsonPath('data.permissions', ['users.view']);
        $this->withToken($token)->getJson('/api/v1/admin/users')->assertOk();

        $this->withoutToken();
        $this->app['auth']->forgetGuards();
        Sanctum::actingAs($actor);
        $this->patchJson('/api/v1/admin/roles/'.$role->id, ['permissions' => []])->assertOk();

        $this->app['auth']->forgetGuards();
        $this->withToken($token)->getJson('/api/v1/admin/users')->assertForbidden();
    }

    public function test_list_filters_and_sorts_by_users_count(): void
    {
        $this->actingAsStaff(Permission::RolesView);
        $busy = Role::create(['name' => 'Курьер', 'guard_name' => 'web']);
        Role::create(['name' => 'Бухгалтер', 'guard_name' => 'web']);
        User::factory()->count(2)->create()->each->assignRole($busy);

        $this->getJson('/api/v1/admin/roles?filter[search]=кур')->assertJsonCount(1, 'data');
        $this->getJson('/api/v1/admin/roles?sort=-users_count')->assertJsonPath('data.0.name', 'Курьер')->assertJsonPath('data.0.users_count', 2);
    }

    public function test_role_given_to_someone_is_not_deleted(): void
    {
        $this->actingAsStaff(Permission::RolesDelete);
        $role = Role::create(['name' => 'Курьер', 'guard_name' => 'web']);
        $empty = Role::create(['name' => 'Пустая', 'guard_name' => 'web']);
        User::factory()->create()->assignRole($role);

        $this->deleteJson('/api/v1/admin/roles/'.$role->id)->assertStatus(422)->assertJsonValidationErrors('role');
        $this->deleteJson('/api/v1/admin/roles/'.$empty->id)->assertNoContent();
    }

    public function test_view_permission_does_not_allow_changes(): void
    {
        $this->actingAsStaff(Permission::RolesView);
        $role = Role::create(['name' => 'X', 'guard_name' => 'web']);

        $this->postJson('/api/v1/admin/roles', ['name' => 'Y', 'permissions' => []])->assertForbidden();
        $this->patchJson('/api/v1/admin/roles/'.$role->id, ['name' => 'Z'])->assertForbidden();
        $this->deleteJson('/api/v1/admin/roles/'.$role->id)->assertForbidden();
    }

    public function test_permission_and_role_changes_reach_the_activity_log(): void
    {
        $this->actingAsSuperAdmin();
        $role = $this->postJson('/api/v1/admin/roles', ['name' => 'Флорист', 'permissions' => ['users.view']])->json('data');
        $this->patchJson("/api/v1/admin/roles/{$role['id']}", ['permissions' => ['users.view', 'roles.view']])->assertOk();
        $user = User::factory()->create(['name' => 'Aysel']);
        $this->patchJson("/api/v1/admin/users/{$user->id}", ['roles' => [$role['id']]])->assertOk();
        $user->delete();

        $log = collect($this->getJson('/api/v1/admin/activity?per_page=100')->assertOk()->json('data'));

        $permissions = $log->first(fn ($e) => $e['subject_type'] === 'role' && isset($e['changes']['old']['permissions']) && $e['changes']['old']['permissions'] !== []);
        $this->assertSame(['roles.view', 'users.view'], $permissions['changes']['attributes']['permissions']);
        $this->assertSame('Флорист', $permissions['subject_name']);

        $roles = $log->first(fn ($e) => $e['subject_type'] === 'user' && isset($e['changes']['attributes']['roles']));
        $this->assertSame(['Флорист'], $roles['changes']['attributes']['roles']);
        // Deleted to the trash, the person still has a name in the log.
        $this->assertSame('Aysel', $roles['subject_name']);
    }

    public function test_nobody_hands_out_permissions_they_do_not_have(): void
    {
        $actor = $this->actingAsStaff(Permission::RolesCreate, Permission::RolesUpdate, Permission::RolesDelete, Permission::OrdersView);
        $own = $actor->roles->first();

        // Not to a new role, not to their own (that would be full access by a detour).
        $this->postJson('/api/v1/admin/roles', ['name' => 'Менеджер', 'permissions' => ['orders.view', 'users.update']])
            ->assertJsonValidationErrors('permissions');
        $this->patchJson("/api/v1/admin/roles/{$own->id}", ['permissions' => [...$own->permissions->pluck('name'), 'roles.view', 'users.update']])
            ->assertJsonValidationErrors('permissions');
        $this->postJson('/api/v1/admin/roles', ['name' => 'Курьер', 'permissions' => ['orders.view']])->assertCreated();

        // A role holding more than they do is not theirs to change or delete.
        $admin = Role::create(['name' => 'Админ', 'guard_name' => 'web']);
        $admin->syncPermissions(['orders.view', 'users.update']);
        $this->patchJson("/api/v1/admin/roles/{$admin->id}", ['name' => 'Пусто', 'permissions' => []])->assertForbidden();
        $this->deleteJson("/api/v1/admin/roles/{$admin->id}")->assertForbidden();
        $this->assertSame(['orders.view', 'users.update'], $admin->fresh()->permissions->pluck('name')->sort()->values()->all());
    }

    public function test_a_role_is_shown_with_its_permissions_and_people(): void
    {
        $this->actingAsStaff(Permission::RolesView);
        $role = Role::create(['name' => 'Флорист', 'guard_name' => 'web']);
        $role->syncPermissions(['orders.view']);
        User::factory()->create()->assignRole($role);

        $this->getJson("/api/v1/admin/roles/{$role->id}")->assertOk()
            ->assertJsonPath('data.name', 'Флорист')->assertJsonPath('data.users_count', 1)
            ->assertJsonPath('data.permissions', ['orders.view']);
    }
}
