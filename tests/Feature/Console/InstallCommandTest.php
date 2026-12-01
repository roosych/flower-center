<?php

namespace Tests\Feature\Console;

use App\Enums\Permission;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Spatie\Permission\Models\Permission as PermissionModel;
use Tests\TestCase;

class InstallCommandTest extends TestCase
{
    use RefreshDatabase;

    public function test_install_brings_the_app_up_to_date_and_can_be_repeated(): void
    {
        PermissionModel::findOrCreate('gone.permission', 'web');

        $this->artisan('app:install')->assertSuccessful();
        $this->artisan('app:install')->assertSuccessful();

        $this->assertSame(count(Permission::cases()), PermissionModel::query()->count());
        $this->assertSame(1, User::query()->where('is_super_admin', true)->count());
    }

    public function test_fresh_is_refused_in_production(): void
    {
        $this->app['env'] = 'production';

        $this->artisan('app:install', ['--fresh' => true, '--force' => true])->assertFailed();
    }
}
