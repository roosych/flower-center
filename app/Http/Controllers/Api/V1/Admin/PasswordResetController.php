<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Actions\Auth\IssueAuthTokenAction;
use App\Actions\Users\InviteUserAction;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\Admin\Auth\ForgotPasswordRequest;
use App\Http\Requests\Api\V1\Admin\Auth\ResetPasswordRequest;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Validation\ValidationException;

use function Illuminate\Support\defer;

/** "Forgot password": a link by email (sent from the queue), then a new password and straight into the panel. */
class PasswordResetController extends Controller
{
    /**
     * Send a reset link.
     *
     * Answers exactly the same whether or not the email belongs to someone, whether they are switched off and whether
     * a link went out a moment ago (a "wait" only for real addresses would reveal who works here).
     * Someone invited who has not set a password yet gets their invitation again instead, at most once a minute.
     * The work is done after the answer has gone out: a real address (a token written, a job queued) must not answer
     * slower than a made-up one.
     *
     * @unauthenticated
     */
    public function store(ForgotPasswordRequest $request, InviteUserAction $invite): JsonResponse
    {
        $email = $request->validated('email');

        defer(function () use ($email, $invite) {
            $user = User::query()->where('email', $email)->where('is_active', true)->first();

            if ($user?->isInvited()) {
                RateLimiter::attempt('invite-mail:'.$user->id, 1, fn () => $invite->remind($user), 60);
            } elseif ($user !== null) {
                // Throttled (a link went out under a minute ago): the earlier email is still good, nothing to say.
                Password::sendResetLink(['email' => $user->email]);
            }
        });

        return response()->json(['message' => __(Password::RESET_LINK_SENT)]);
    }

    /**
     * Set a new password with the link's token and sign in on this device. Every other session ends; the email counts
     * as confirmed (the link came to it). A switched-off person's link does not work — told only to the link's holder.
     *
     * @unauthenticated
     */
    public function update(ResetPasswordRequest $request, IssueAuthTokenAction $issue): JsonResponse
    {
        $changed = null;
        $inactive = false;
        $status = Password::reset(
            $request->safe()->only(['email', 'token', 'password', 'password_confirmation']),
            function (User $user, string $password) use (&$changed, &$inactive) {
                if (! $user->is_active) {
                    $inactive = true;

                    return;
                }
                $user->forceFill([
                    'password' => $password,
                    'invite_token' => null,
                    'email_verified_at' => $user->email_verified_at ?? now(),
                    'last_login_at' => now(),
                ])->save();
                $user->tokens()->delete();
                $changed = $user;
            },
        );

        if ($inactive) {
            throw ValidationException::withMessages(['email' => __('auth.inactive')]);
        }
        if ($status !== Password::PASSWORD_RESET || $changed === null) {
            // "No such user" would tell a stranger which addresses work here: to them it is just a bad link.
            throw ValidationException::withMessages(['email' => __($status === Password::INVALID_USER ? Password::INVALID_TOKEN : $status)]);
        }

        return $issue->respond($changed, $request->validated('device_name') ?? (string) $request->userAgent() ?: 'web');
    }
}
