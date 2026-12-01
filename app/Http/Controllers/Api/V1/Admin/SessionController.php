<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Actions\Auth\AuthenticateUserAction;
use App\Actions\Auth\IssueAuthTokenAction;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\Admin\Auth\LoginRequest;
use App\Http\Resources\V1\CurrentUserResource;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

/** Signing in and out of the admin panel. */
class SessionController extends Controller
{
    /**
     * Sign in.
     *
     * Returns a bearer token; the admin panel keeps it in an httpOnly cookie, out of reach of the page's scripts.
     *
     * @unauthenticated
     */
    public function store(LoginRequest $request, AuthenticateUserAction $authenticate, IssueAuthTokenAction $issue): JsonResponse
    {
        $user = $authenticate->handle($request->validated('email'), $request->validated('password'), (string) $request->ip());
        $token = $issue->handle($user, $request->validated('device_name') ?? (string) $request->userAgent() ?: 'web');

        return response()->json([
            'data' => [
                'token' => $token->plainTextToken,
                'expires_at' => $token->accessToken->expires_at,
                'user' => new CurrentUserResource($user->load('roles')),
            ],
        ]);
    }

    /** Sign out on this device. */
    public function destroy(Request $request): Response
    {
        $request->user()->currentAccessToken()->delete();

        return response()->noContent();
    }
}
