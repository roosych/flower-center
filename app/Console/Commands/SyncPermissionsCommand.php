<?php

namespace App\Console\Commands;

use App\Enums\Permission;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;
use Spatie\Permission\Models\Permission as PermissionModel;
use Spatie\Permission\PermissionRegistrar;

/** Writes the permissions from App\Enums\Permission to the database. Run after every deployment. */
#[Signature('permissions:sync')]
#[Description('Create permissions defined in code and remove the ones that are gone')]
class SyncPermissionsCommand extends Command
{
    public function handle(PermissionRegistrar $registrar): int
    {
        $names = Permission::values();

        foreach ($names as $name) {
            PermissionModel::findOrCreate($name, 'web');
        }

        $removed = PermissionModel::query()->where('guard_name', 'web')->whereNotIn('name', $names)->delete();
        $registrar->forgetCachedPermissions();

        $this->info(sprintf('Permissions: %d in code, %d removed.', count($names), $removed));

        return self::SUCCESS;
    }
}
