<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\Admin\Auth\UpdatePasswordRequest;
use App\Http\Requests\Api\V1\Admin\Auth\UpdateProfileRequest;
use App\Http\Resources\V1\CurrentUserResource;
use App\Http\Resources\V1\SessionResource;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Password;

/** The signed-in person: profile, password, sessions. */
class ProfileController extends Controller
{
    /** Who is signed in, with their roles and permissions. */
    public function show(Request $request): CurrentUserResource
    {
        return new CurrentUserResource($request->user()->load('roles'));
    }

    /** Change name, phone or interface language. */
    public function update(UpdateProfileRequest $request): CurrentUserResource
    {
        $user = $request->user();
        $user->update($request->validated());

        return new CurrentUserResource($user->load('roles'));
    }

    /** Change the password. Other devices are signed out; this one stays. */
    public function updatePassword(UpdatePasswordRequest $request): Response
    {
        $user = $request->user();
        $user->update(['password' => $request->validated('password')]);
        // A reset link emailed earlier must not undo the new password.
        Password::broker()->deleteToken($user);
        $user->tokens()->whereKeyNot($user->currentAccessToken()->getKey())->delete();

        return response()->noContent();
    }

    /** Devices and browsers the person is signed in on. */
    public function sessions(Request $request): AnonymousResourceCollection
    {
        return SessionResource::collection(
            $request->user()->tokens()->where(fn ($q) => $q->whereNull('expires_at')->orWhere('expires_at', '>', now()))
                ->latest('last_used_at')->get(),
        );
    }

    /** Sign out on one device. */
    public function destroySession(Request $request, int $session): Response
    {
        $request->user()->tokens()->whereKey($session)->firstOrFail()->delete();

        return response()->noContent();
    }
}
