<?php

namespace App\Actions\Partners;

use App\Enums\PartnerStatus;
use App\Models\Partner;
use App\Sms\Contracts\SmsSender;
use Illuminate\Validation\ValidationException;

/**
 * Approves an application (the owner gets an SMS), blocks a partner (every sign-in of its people ends, a reason is
 * kept), unblocks, or turns an application down (it is removed: nothing was bought).
 */
class ChangePartnerStatus
{
    public function __construct(private SmsSender $sms) {}

    public function approve(Partner $partner): Partner
    {
        if ($partner->status !== PartnerStatus::Pending) {
            throw ValidationException::withMessages(['status' => __('partners.not_pending')]);
        }
        $partner->update(['status' => PartnerStatus::Active, 'approved_at' => now(), 'approved_by' => auth()->id()]);
        if ($owner = $partner->owner) {
            $this->sms->send($owner->phone, __('partners.sms.approved', ['name' => $partner->name], $owner->locale->value));
        }

        return $partner;
    }

    public function block(Partner $partner, string $reason): Partner
    {
        $partner->update(['status' => PartnerStatus::Blocked, 'blocked_reason' => trim($reason)]);
        $partner->users->each(fn ($user) => $user->tokens()->delete());

        return $partner;
    }

    /** Back to where it was: active once approved, otherwise still an application. */
    public function unblock(Partner $partner): Partner
    {
        if ($partner->status !== PartnerStatus::Blocked) {
            throw ValidationException::withMessages(['status' => __('partners.not_blocked')]);
        }
        $partner->update(['status' => $partner->approved_at ? PartnerStatus::Active : PartnerStatus::Pending, 'blocked_reason' => null]);

        return $partner;
    }

    public function reject(Partner $partner): void
    {
        if ($partner->status !== PartnerStatus::Pending) {
            throw ValidationException::withMessages(['status' => __('partners.reject_only_pending')]);
        }
        $partner->users->each(fn ($user) => $user->tokens()->delete());
        $partner->delete();
    }
}
