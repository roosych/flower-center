<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Spatie\Activitylog\Models\Concerns\LogsActivity;
use Spatie\Activitylog\Support\LogOptions;
use Spatie\Permission\Models\Role as SpatieRole;
use Spatie\Permission\PermissionRegistrar;

/**
 * A role the owner composes in the panel from the permissions in App\Enums\Permission.
 * The package caches roles and permissions and clears that cache whenever a role or its permissions change.
 */
class Role extends SpatieRole
{
    use LogsActivity;

    protected $fillable = ['name', 'guard_name', 'description'];

    /**
     * The package looks the user model up by the default guard, which auth:sanctum switches to "sanctum"
     * (a guard without a provider), and then has no model. The panel's roles always belong to User.
     */
    public function users(): BelongsToMany
    {
        return $this->morphedByMany(
            User::class,
            'model',
            config('permission.table_names.model_has_roles'),
            app(PermissionRegistrar::class)->pivotRole,
            config('permission.column_names.model_morph_key'),
        );
    }

    public function getActivitylogOptions(): LogOptions
    {
        return LogOptions::defaults()
            ->logOnly(['name', 'description'])
            ->logOnlyDirty()
            ->dontLogEmptyChanges();
    }
}
