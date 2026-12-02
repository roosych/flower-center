<?php

namespace App\Actions\Users;

use App\Models\Role;
use App\Models\User;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Creates or changes a staff member, with their roles.
 *  - only someone with full access can give or take full access, or change anyone who has it;
 *  - without full access nobody changes their own roles (no granting yourself more), gives roles with permissions
 *    they do not have, or changes someone who has more than they do (their password would open those permissions);
 *  - nobody switches off or demotes themselves, and the last person with full access stays;
 *  - nobody sets a password for someone else: a new member gets an invitation by email (sent from the queue) and sets
 *    their own;
 *  - the email is the sign-in and where every link goes: given once, when the member is added, and never changed
 *    (otherwise whoever changes it could send a reset link to themselves and sign in as the person);
 *  - a switched-off account signs the person out everywhere.
 */
class SaveUserAction
{
    public function __construct(private readonly InviteUserAction $invite) {}

    /**
     * @param  array{name?: string, email?: string (only when adding), phone?: ?string, telegram_id?: ?int, locale?: string,
     *     is_active?: bool, is_super_admin?: bool, roles?: list<int>}  $data
     */
    public function handle(User $actor, array $data, ?User $user = null): User
    {
        $user ??= new User;
        $isSelf = $user->exists && $user->is($actor);

        if ($user->exists && $user->is_super_admin && ! $actor->is_super_admin) {
            throw new AuthorizationException(__('admin.users.super_admin_protected'));
        }

        if ($user->exists && ! $isSelf && ! $actor->covers($user)) {
            throw new AuthorizationException(__('admin.users.above_you'));
        }
        if (array_key_exists('roles', $data)) {
            $granted = Role::query()->whereKey($data['roles'])->with('permissions:id,name')->get()->flatMap(fn (Role $role) => $role->permissions->pluck('name'));
            if (($missing = $actor->missingPermissions($granted)) !== []) {
                throw ValidationException::withMessages(['roles' => __('admin.permissions_not_yours', ['list' => User::permissionLabels($missing)])]);
            }
        }
        if ($isSelf && ! $actor->is_super_admin && array_key_exists('roles', $data)
            && collect($data['roles'])->map(fn ($id) => (int) $id)->sort()->values()->all() !== $user->roles->pluck('id')->sort()->values()->all()) {
            throw ValidationException::withMessages(['roles' => __('admin.users.cannot_change_own_roles')]);
        }

        if (array_key_exists('is_super_admin', $data) && (bool) $data['is_super_admin'] !== $user->is_super_admin) {
            if (! $actor->is_super_admin) {
                throw ValidationException::withMessages(['is_super_admin' => __('admin.users.super_admin_only')]);
            }
            if (! $data['is_super_admin']) {
                $this->ensureAnotherSuperAdmin($user, 'is_super_admin');
            }
        }

        if ($isSelf && array_key_exists('is_active', $data) && ! $data['is_active']) {
            throw ValidationException::withMessages(['is_active' => __('admin.users.cannot_deactivate_self')]);
        }

        if ($user->exists && $user->is_super_admin && array_key_exists('is_active', $data) && ! $data['is_active']) {
            $this->ensureAnotherSuperAdmin($user, 'is_active');
        }

        return DB::transaction(function () use ($actor, $user, $data) {
            $attributes = Arr::only($data, ['name', 'phone', 'telegram_id', 'locale', 'is_active', 'is_super_admin']);
            if (! $user->exists && isset($data['email'])) {
                $attributes['email'] = $data['email'];
            }

            $user->fill($attributes);
            if (! $user->exists) {
                $user->is_active ??= true; // the column's default, known before saving
            }
            $user->save();

            // Switched off: no invitation (its link would not work); switching on sends one if there is none working.
            $switchedOn = ! $user->wasRecentlyCreated && $user->wasChanged('is_active') && $user->inviteUrl() === null;
            if ($user->isInvited() && $user->is_active && ($user->wasRecentlyCreated || $switchedOn)) {
                $this->invite->handle($user, $actor);
            }

            if (array_key_exists('roles', $data)) {
                $before = $user->wasRecentlyCreated ? [] : $user->roles()->pluck('name')->sort()->values()->all();
                $user->syncRoles($data['roles']);
                $after = $user->roles()->pluck('name')->sort()->values()->all();

                if ($before !== $after) {
                    activity()->performedOn($user)->event('updated')
                        ->withChanges(['attributes' => ['roles' => $after], 'old' => ['roles' => $before]])
                        ->log('updated');
                }
            }

            if (! $user->is_active) {
                $user->tokens()->delete();
            }

            return $user->load('roles');
        });
    }

    private function ensureAnotherSuperAdmin(User $user, string $field): void
    {
        $others = User::query()
            ->where('is_super_admin', true)
            ->where('is_active', true)
            ->whereKeyNot($user->getKey())
            ->exists();

        if (! $others) {
            throw ValidationException::withMessages([$field => __('admin.users.last_super_admin')]);
        }
    }
}
