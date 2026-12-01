<?php

namespace Tests;

use App\Enums\Permission;
use App\Models\Role;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Foundation\Testing\TestCase as BaseTestCase;
use Laravel\Sanctum\Sanctum;

abstract class TestCase extends BaseTestCase
{
    protected function setUp(): void
    {
        parent::setUp();

        if (in_array(RefreshDatabase::class, class_uses_recursive($this), true)) {
            $this->artisan('permissions:sync');
        }
    }

    /** A signed-in staff member who has exactly these permissions through one role. */
    protected function actingAsStaff(Permission ...$permissions): User
    {
        $user = User::factory()->create();

        if ($permissions !== []) {
            $role = Role::create(['name' => 'role-'.uniqid(), 'guard_name' => 'web']);
            $role->syncPermissions(array_map(fn (Permission $p) => $p->value, $permissions));
            $user->assignRole($role);
        }

        Sanctum::actingAs($user);

        return $user;
    }

    protected function actingAsSuperAdmin(): User
    {
        $user = User::factory()->superAdmin()->create();
        Sanctum::actingAs($user);

        return $user;
    }
}
