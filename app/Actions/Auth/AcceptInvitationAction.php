<?php

namespace App\Actions\Auth;

use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * The invited staff member opens the link and sets their password: the link is spent, the email counts as confirmed
 * (the link came to it), and they are signed in at once.
 */
class AcceptInvitationAction
{
    /** Who the link is for, while it works; otherwise a validation error on `token`. */
    public function find(string $email, #[\SensitiveParameter] string $token, bool $lock = false): User
    {
        $user = User::query()->where('email', mb_strtolower($email))->when($lock, fn ($q) => $q->lockForUpdate())->first();
        $stored = $user?->inviteToken();

        $valid = $user !== null
            && $user->isInvited()
            && $stored !== null
            && hash_equals($stored, $token)
            && $user->inviteExpiresAt()?->isFuture();

        if (! $valid) {
            throw ValidationException::withMessages(['token' => __('admin.invite.invalid')]);
        }
        if (! $user->is_active) {
            throw ValidationException::withMessages(['token' => __('auth.inactive')]);
        }

        return $user;
    }

    /** Under a row lock: two tabs (or two people) sending the same link at once — only the first one gets in. */
    public function handle(string $email, #[\SensitiveParameter] string $token, #[\SensitiveParameter] string $password): User
    {
        return DB::transaction(function () use ($email, $token, $password) {
            $user = $this->find($email, $token, lock: true);

            $user->forceFill([
                'password' => $password,
                'invite_token' => null,
                'email_verified_at' => $user->email_verified_at ?? now(),
                'last_login_at' => now(),
            ])->saveQuietly();

            activity()->performedOn($user)->causedBy($user)->event('joined')->log('joined');

            return $user;
        });
    }
}
