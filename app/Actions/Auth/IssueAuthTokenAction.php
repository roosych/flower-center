<?php

namespace App\Actions\Auth;

use App\Http\Resources\V1\CurrentUserResource;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Laravel\Sanctum\NewAccessToken;

/** One token per sign-in (browser or device); it expires after the days in config/sanctum.php. */
class IssueAuthTokenAction
{
    public function handle(User $user, string $deviceName): NewAccessToken
    {
        $minutes = config('sanctum.expiration');

        return $user->createToken(
            mb_substr($deviceName, 0, 255),
            ['*'],
            $minutes ? now()->addMinutes((int) $minutes) : null,
        );
    }

    /** The answer of every way in (sign-in, accepted invitation, new password): the token and who it is. */
    public function respond(User $user, string $deviceName): JsonResponse
    {
        $token = $this->handle($user, $deviceName);

        return response()->json([
            'data' => [
                'token' => $token->plainTextToken,
                'expires_at' => $token->accessToken->expires_at,
                'user' => new CurrentUserResource($user->load('roles')),
            ],
        ]);
    }
}
