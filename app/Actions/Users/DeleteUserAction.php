<?php

namespace App\Actions\Users;

use App\Models\User;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Password;
use Illuminate\Validation\ValidationException;

/**
 * Moves a staff member to the trash (they can be restored) and signs them out everywhere. Their emailed links (an
 * invitation, a password reset) die with it: restoring must not bring back a link that went to a mistyped address.
 */
class DeleteUserAction
{
    public function handle(User $actor, User $user): void
    {
        if ($user->is($actor)) {
            throw ValidationException::withMessages(['user' => __('admin.users.cannot_delete_self')]);
        }

        if ($user->is_super_admin && ! $actor->is_super_admin) {
            throw new AuthorizationException(__('admin.users.super_admin_protected'));
        }

        if (! $actor->covers($user)) {
            throw new AuthorizationException(__('admin.users.above_you'));
        }
        if ($user->is_super_admin && ! User::query()->where('is_super_admin', true)->where('is_active', true)->whereKeyNot($user->getKey())->exists()) {
            throw ValidationException::withMessages(['user' => __('admin.users.last_super_admin')]);
        }

        DB::transaction(function () use ($user) {
            $user->tokens()->delete();
            Password::broker()->deleteToken($user);
            $user->forceFill(['invite_token' => null])->saveQuietly();
            $user->delete();
        });
    }
}
