<?php

namespace App\Actions\Roles;

use App\Models\Role;
use App\Models\User;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Validation\ValidationException;

/** A role still given to someone is not deleted: nobody loses access without noticing. */
class DeleteRoleAction
{
    public function handle(User $actor, Role $role): void
    {
        if ($actor->missingPermissions($role->permissions()->pluck('name')) !== []) {
            throw new AuthorizationException(__('admin.roles.above_you'));
        }
        $count = $role->users()->count();

        if ($count > 0) {
            throw ValidationException::withMessages(['role' => __('admin.roles.has_users', ['count' => $count])]);
        }

        $role->delete();
    }
}
