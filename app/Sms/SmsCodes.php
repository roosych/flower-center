<?php

namespace App\Sms;

use App\Sms\Contracts\SmsSender;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\ValidationException;

/**
 * One-time sign-in codes by SMS: a short random code (or the fixed test code outside production), kept as a hash,
 * valid for a few minutes and a few tries. A new one is sent no sooner than a minute after the last, and only a few
 * an hour and a day to one phone.
 */
class SmsCodes
{
    public function __construct(private SmsSender $sms) {}

    /** @return array{expires_in: int, resend_in: int} */
    public function send(string $phone, ?string $ip, string $locale): array
    {
        $last = DB::table('sms_codes')->where('phone', $phone)->latest('id')->first();
        $wait = $last ? (int) config('sms.resend_seconds') - (int) now()->diffInSeconds($last->created_at, true) : 0;
        if ($wait > 0) {
            throw ValidationException::withMessages(['phone' => __('partners.code_wait', ['seconds' => $wait])])->status(429);
        }
        if (DB::table('sms_codes')->where('phone', $phone)->where('created_at', '>', now()->subHour())->count() >= (int) config('sms.codes_per_hour')) {
            throw ValidationException::withMessages(['phone' => __('partners.code_too_many')])->status(429);
        }
        if (DB::table('sms_codes')->where('phone', $phone)->where('created_at', '>', now()->subDay())->count() >= (int) config('sms.codes_per_day')) {
            throw ValidationException::withMessages(['phone' => __('partners.code_too_many_today')])->status(429);
        }

        $length = (int) config('sms.code_length');
        $code = config('sms.test_code') ?: str_pad((string) random_int(0, 10 ** $length - 1), $length, '0', STR_PAD_LEFT);
        DB::table('sms_codes')->insert([
            'phone' => $phone,
            'code_hash' => Hash::make($code),
            'expires_at' => now()->addMinutes((int) config('sms.code_minutes')),
            'ip' => $ip,
            'created_at' => now(),
        ]);
        $this->sms->send($phone, __('partners.sms.code', ['code' => $code], $locale));

        return ['expires_in' => (int) config('sms.code_minutes') * 60, 'resend_in' => (int) config('sms.resend_seconds')];
    }

    /** Checks the latest code sent to the phone; used once. A wrong one costs a try. */
    public function verify(string $phone, string $code): void
    {
        $problem = DB::transaction(function () use ($phone, $code) {
            $row = DB::table('sms_codes')->where('phone', $phone)->whereNull('used_at')->latest('id')->lockForUpdate()->first();
            if ($row === null || now()->greaterThan($row->expires_at)) {
                return 'code_expired';
            }
            if ($row->attempts >= (int) config('sms.code_attempts')) {
                return 'code_attempts';
            }
            if (! Hash::check($code, $row->code_hash)) {
                DB::table('sms_codes')->where('id', $row->id)->increment('attempts');

                return $row->attempts + 1 >= (int) config('sms.code_attempts') ? 'code_attempts' : 'code_wrong';
            }
            DB::table('sms_codes')->where('id', $row->id)->update(['used_at' => now()]);

            return null;
        });

        if ($problem !== null) {
            throw ValidationException::withMessages(['code' => __("partners.{$problem}")]);
        }
    }
}
