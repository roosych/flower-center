<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Actions\Auth\AcceptInvitationAction;
use App\Actions\Auth\IssueAuthTokenAction;
use App\Actions\Users\InviteUserAction;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\Admin\Auth\AcceptInvitationRequest;
use App\Http\Requests\Api\V1\Admin\Users\ManageUserAccessRequest;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Validation\ValidationException;

/**
 * A new staff member gets an invitation by email, sets their own password and lands in the panel signed in.
 * Nobody sets a password for someone else: a staff member with one gets a reset link instead.
 */
class InvitationController extends Controller
{
    /**
     * Check an invitation link: whom it is for.
     *
     * @unauthenticated
     */
    public function show(AcceptInvitationRequest $request, AcceptInvitationAction $accept): JsonResponse
    {
        $user = $accept->find($request->validated('email'), $request->validated('token'));

        return response()->json(['data' => ['name' => $user->name, 'email' => $user->email, 'locale' => $user->locale]]);
    }

    /**
     * Accept an invitation: set the password and sign in on this device.
     *
     * @unauthenticated
     */
    public function accept(AcceptInvitationRequest $request, AcceptInvitationAction $accept, IssueAuthTokenAction $issue): JsonResponse
    {
        $user = $accept->handle($request->validated('email'), $request->validated('token'), $request->validated('password'));

        return $issue->respond($user, $request->validated('device_name') ?? (string) $request->userAgent() ?: 'web');
    }

    /** Email the invitation again: a new link, the old one stops working. At most once a minute per person. */
    public function resend(ManageUserAccessRequest $request, User $user, InviteUserAction $invite): JsonResponse
    {
        $sent = RateLimiter::attempt('invite-mail:'.$user->id, 1, fn () => $invite->handle($user, $request->user()), 60);
        if ($sent === false) {
            throw ValidationException::withMessages(['email' => __('admin.users.invite_throttled')])->status(429);
        }

        return $this->state($user);
    }

    /** The invitation link to pass on by hand (WhatsApp and the like): the current one, or a new one if it expired. */
    public function link(ManageUserAccessRequest $request, User $user, InviteUserAction $invite): JsonResponse
    {
        $url = $invite->link($user, $request->user());

        return response()->json(['data' => ['url' => $url, 'expires_at' => $user->inviteExpiresAt()]]);
    }

    /** Email a staff member who has a password a link to set a new one (nobody sets it for them). */
    public function passwordReset(ManageUserAccessRequest $request, User $user): JsonResponse
    {
        if ($user->isInvited()) {
            throw ValidationException::withMessages(['email' => __('admin.users.not_joined')]);
        }
        if (! $user->is_active) {
            throw ValidationException::withMessages(['email' => __('auth.inactive')]);
        }

        $status = Password::sendResetLink(['email' => $user->email]);
        if ($status === Password::RESET_THROTTLED) {
            throw ValidationException::withMessages(['email' => __($status)])->status(429);
        }

        activity()->performedOn($user)->causedBy($request->user())->event('password_reset')->log('password_reset');

        return response()->json(['message' => __('admin.users.reset_sent', ['email' => $user->email])]);
    }

    private function state(User $user): JsonResponse
    {
        return response()->json(['data' => [
            'invited_at' => $user->invited_at,
            'expires_at' => $user->inviteExpiresAt(),
        ]]);
    }
}
