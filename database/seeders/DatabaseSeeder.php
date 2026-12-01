<?php

namespace Database\Seeders;

use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Artisan;

class DatabaseSeeder extends Seeder
{
    /**
     * Permissions from code and the first person with full access (ADMIN_EMAIL / ADMIN_PASSWORD).
     * Roles are not seeded: the owner creates them in the panel.
     */
    public function run(): void
    {
        Artisan::call('permissions:sync');

        User::query()->firstOrCreate(
            ['email' => mb_strtolower((string) env('ADMIN_EMAIL', 'admin@example.com'))],
            [
                'name' => env('ADMIN_NAME', 'Администратор'),
                'password' => env('ADMIN_PASSWORD', 'password1'),
                'is_super_admin' => true,
                'email_verified_at' => now(),
            ],
        );
    }
}
