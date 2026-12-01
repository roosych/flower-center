<?php

namespace App\Http\Controllers\Api\V1\Partner;

use App\Actions\Partners\SavePartner;
use App\Actions\Partners\SignInPartnerUser;
use App\Enums\Locale;
use App\Enums\PartnerStatus;
use App\Enums\PartnerType;
use App\Http\Controllers\Controller;
use App\Models\PartnerUser;
use App\Rules\AzPhone;
use App\Sms\SmsCodes;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/**
 * Signing in to the partner app by phone, without a password:
 * 1. `POST auth/code` {phone} — an SMS with a code;
 * 2. `POST auth/verify` {phone, code, device_name} — a known number gets a token; a new one gets a `signup_token`;
 * 3. `POST auth/register` {signup_token, name, company, type, voen?, address?, locale?, device_name} — an application,
 *    signed in at once, waiting for the shop's approval (`partner.status` = pending: no wholesale prices yet).
 */
class AuthController extends Controller
{
    private const SIGNUP_MINUTES = 30;

    public function code(Request $request, SmsCodes $codes): JsonResponse
    {
        $data = $request->validate(['phone' => ['required', new AzPhone], 'locale' => ['sometimes', Rule::enum(Locale::class)]]);
        $user = PartnerUser::query()->with('partner')->where('phone', $data['phone'])->first();
        // No SMS is spent on a number that could not sign in anyway.
        if ($user && (! $user->is_active || $user->partner->status === PartnerStatus::Blocked)) {
            throw ValidationException::withMessages(['phone' => __('partners.blocked')])->status(403);
        }
        $locale = $user?->locale ?? ($data['locale'] ?? app()->getLocale());

        return response()->json(['data' => $codes->send($data['phone'], $request->ip(), $locale instanceof Locale ? $locale->value : $locale)], 202);
    }

    public function verify(Request $request, SmsCodes $codes, SignInPartnerUser $signIn): JsonResponse
    {
        $data = $request->validate([
            'phone' => ['required', new AzPhone],
            'code' => ['required', 'string', 'max:10'],
            'device_name' => ['required', 'string', 'max:255'],
        ]);
        $codes->verify($data['phone'], $data['code']);

        $user = PartnerUser::query()->with('partner')->where('phone', $data['phone'])->first();
        if ($user === null) {
            $token = Str::random(48);
            Cache::put("partner-signup:{$token}", $data['phone'], now()->addMinutes(self::SIGNUP_MINUTES));

            return response()->json(['data' => ['signup_token' => $token, 'expires_in' => self::SIGNUP_MINUTES * 60]]);
        }
        if (! $user->is_active || $user->partner->status === PartnerStatus::Blocked) {
            throw ValidationException::withMessages(['phone' => __('partners.blocked')])->status(403);
        }

        return $this->signedIn($user, $signIn->handle($user, $data['device_name'])->plainTextToken);
    }

    public function register(Request $request, SavePartner $save, SignInPartnerUser $signIn): JsonResponse
    {
        $data = $request->validate([
            'signup_token' => ['required', 'string'],
            'name' => ['required', 'string', 'max:100'],
            'company' => ['required', 'string', 'max:150'],
            'type' => ['required', Rule::enum(PartnerType::class)],
            'voen' => ['nullable', 'digits:10', Rule::unique('partners', 'voen')],
            'address' => ['nullable', 'string', 'max:255'],
            'locale' => ['sometimes', Rule::enum(Locale::class)],
            'device_name' => ['required', 'string', 'max:255'],
        ]);
        $phone = Cache::pull("partner-signup:{$data['signup_token']}");
        if ($phone === null) {
            throw ValidationException::withMessages(['signup_token' => __('partners.signup_expired')]);
        }
        if (PartnerUser::query()->where('phone', $phone)->exists()) {
            throw ValidationException::withMessages(['phone' => __('partners.phone_taken')]);
        }

        $user = $save->register($data, $phone);
        activity()->performedOn($user->partner)->causedBy($user)->event('created')
            ->withChanges(['attributes' => ['name' => $user->partner->name, 'status' => PartnerStatus::Pending->value]])->log('created');

        return $this->signedIn($user->load('partner'), $signIn->handle($user, $data['device_name'])->plainTextToken, 201);
    }

    public function me(Request $request): JsonResponse
    {
        return response()->json(['data' => $this->profile($request->user()->load('partner'))]);
    }

    public function logout(Request $request): Response
    {
        $request->user()->currentAccessToken()->delete();

        return response()->noContent();
    }

    private function signedIn(PartnerUser $user, string $token, int $status = 200): JsonResponse
    {
        return response()->json(['data' => ['token' => $token, ...$this->profile($user)]], $status);
    }

    private function profile(PartnerUser $user): array
    {
        return [
            'user' => ['id' => $user->id, 'name' => $user->name, 'phone' => $user->phone, 'role' => $user->role, 'locale' => $user->locale],
            'partner' => ['id' => $user->partner->id, 'name' => $user->partner->name, 'type' => $user->partner->type, 'status' => $user->partner->status],
        ];
    }
}
