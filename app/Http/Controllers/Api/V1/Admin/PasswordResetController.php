<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\Admin\Auth\ForgotPasswordRequest;
use App\Http\Requests\Api\V1\Admin\Auth\ResetPasswordRequest;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Password;
use Illuminate\Validation\ValidationException;

/** "Forgot password": a link by email, then a new password. */
class PasswordResetController extends Controller
{
    /**
     * Send a reset link.
     *
     * Answers the same whether or not the email belongs to someone, so the form does not reveal who works here.
     *
     * @unauthenticated
     */
    public function store(ForgotPasswordRequest $request): JsonResponse
    {
        $user = User::query()->where('email', $request->validated('email'))->where('is_active', true)->first();

        if ($user !== null) {
            $status = Password::sendResetLink(['email' => $user->email]);

            if ($status === Password::RESET_THROTTLED) {
                throw ValidationException::withMessages(['email' => __($status)])->status(429);
            }
        }

        return response()->json(['message' => __(Password::RESET_LINK_SENT)]);
    }

    /**
     * Set a new password with the link's token. Signs the person out on every device.
     *
     * @unauthenticated
     */
    public function update(ResetPasswordRequest $request): JsonResponse
    {
        $status = Password::reset(
            $request->validated(),
            function (User $user, string $password) {
                $user->forceFill(['password' => $password])->save();
                $user->tokens()->delete();
            },
        );

        if ($status !== Password::PASSWORD_RESET) {
            throw ValidationException::withMessages(['email' => __($status)]);
        }

        return response()->json(['message' => __($status)]);
    }
}
