<?php

namespace App\Actions\Users;

use App\Models\User;
use App\Notifications\InvitationNotification;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

/**
 * Gives a staff member without a password a new invitation link (the old one stops working) and, unless only the link
 * is wanted, emails it from the queue. Written to the log as "invited"; every copy of the link as "invite_link" — whoever
 * holds the link can become that person, so the log says who took it.
 */
class InviteUserAction
{
    public function handle(User $user, ?User $by = null, bool $send = true): string
    {
        $this->ensureInvitable($user);

        $user->forceFill(['invite_token' => Str::random(64), 'invited_at' => now()])->saveQuietly();

        if ($send) {
            $this->send($user, $by);
        }

        activity()->performedOn($user)->causedBy($by)->event('invited')
            ->withProperties(['email' => $user->email, 'sent' => $send])
            ->log('invited');

        return (string) $user->inviteUrl();
    }

    /** The same link once more by email, while it works (a copied one keeps working); else a new one. */
    public function remind(User $user): void
    {
        $this->ensureInvitable($user);

        if ($user->inviteUrl() === null) {
            $this->handle($user);

            return;
        }

        $this->send($user, null);
        activity()->performedOn($user)->event('invited')
            ->withProperties(['email' => $user->email, 'sent' => true, 'reminder' => true])
            ->log('invited');
    }

    /** The link to copy: the current one while it works, else a new one (not emailed). */
    public function link(User $user, User $by): string
    {
        $this->ensureInvitable($user);
        $url = $user->inviteUrl() ?? $this->handle($user, $by, send: false);

        activity()->performedOn($user)->causedBy($by)->event('invite_link')->log('invite_link');

        return $url;
    }

    private function send(User $user, ?User $by): void
    {
        $user->notify(new InvitationNotification($by && ! $by->is($user) ? $by->name : null));
    }

    /** Only someone who has not joined and may sign in: a switched-off person's link would not work anyway. */
    private function ensureInvitable(User $user): void
    {
        if (! $user->isInvited()) {
            throw ValidationException::withMessages(['email' => __('admin.users.already_joined')]);
        }
        if (! $user->is_active) {
            throw ValidationException::withMessages(['email' => __('auth.inactive')]);
        }
    }
}
