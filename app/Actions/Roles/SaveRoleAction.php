<?php

namespace App\Actions\Roles;

use App\Models\Role;
use App\Models\User;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Creates or changes a role and its permissions (a change of permissions is written to the activity log). The permission package clears its cache on its own
 * when a role or its permissions change, so every next request sees the new access.
 *
 * Without full access a person gives a role only permissions they have themselves, and does not touch a role that
 * holds more than they do: otherwise "roles.update" would be full access by a detour.
 */
class SaveRoleAction
{
    /** @param array{name?: string, description?: ?string, permissions?: list<string>} $data */
    public function handle(User $actor, array $data, ?Role $role = null): Role
    {
        if ($role?->exists && $actor->missingPermissions($role->permissions()->pluck('name')) !== []) {
            throw new AuthorizationException(__('admin.roles.above_you'));
        }
        if (array_key_exists('permissions', $data) && ($missing = $actor->missingPermissions($data['permissions'])) !== []) {
            throw ValidationException::withMessages(['permissions' => __('admin.permissions_not_yours', ['list' => User::permissionLabels($missing)])]);
        }

        return DB::transaction(function () use ($data, $role) {
            $role ??= new Role(['guard_name' => 'web']);
            $role->fill(array_intersect_key($data, array_flip(['name', 'description'])))->save();

            if (array_key_exists('permissions', $data)) {
                $before = $role->wasRecentlyCreated ? [] : $role->permissions()->pluck('name')->sort()->values()->all();
                $role->syncPermissions($data['permissions']);
                $after = collect($data['permissions'])->unique()->sort()->values()->all();

                // The package syncs the pivot without touching the role, so its own log misses what matters most.
                if ($before !== $after) {
                    activity()->performedOn($role)->event('updated')
                        ->withChanges(['attributes' => ['permissions' => $after], 'old' => ['permissions' => $before]])
                        ->log('updated');
                }
            }

            return $role->load('permissions')->loadCount('users');
        });
    }
}
