<?php

namespace App\Actions\Partners;

use App\Enums\PartnerRole;
use App\Enums\PartnerStatus;
use App\Models\Partner;
use App\Models\PartnerUser;
use App\Models\PriceGroup;
use App\Sms\Contracts\SmsSender;
use Illuminate\Support\Facades\DB;

/**
 * Adds or changes a partner with its owner (name, phone, language). One added by staff is active at once and its
 * owner gets an SMS saying they can sign in; one applying by themselves (`register`) waits for approval.
 */
class SavePartner
{
    public function __construct(private SmsSender $sms) {}

    /** @param  array{name?: string, voen?: ?string, type?: string, address?: ?string, note?: ?string, manager_id?: ?int, owner?: array{name: string, phone: string, locale?: string}}  $data */
    public function handle(array $data, ?Partner $partner = null): Partner
    {
        $creating = $partner === null;

        $partner = DB::transaction(function () use ($data, $partner) {
            $partner ??= new Partner([
                'status' => PartnerStatus::Active, 'approved_at' => now(), 'approved_by' => auth()->id(), 'price_group_id' => PriceGroup::default()?->id,
            ]);
            $partner->fill(collect($data)->only(['name', 'voen', 'type', 'address', 'note', 'manager_id', 'price_group_id', 'credit_limit', 'payment_days'])->all())->save();

            if (isset($data['owner'])) {
                $owner = $partner->owner ?? new PartnerUser(['partner_id' => $partner->id, 'role' => PartnerRole::Owner]);
                $owner->fill(collect($data['owner'])->only(['name', 'phone', 'locale'])->all())->save();
                // A new number: the old one's sign-ins end.
                if (! $owner->wasRecentlyCreated && $owner->wasChanged('phone')) {
                    $owner->tokens()->delete();
                }
            }

            return $partner->load(['owner', 'manager', 'priceGroup']);
        });

        if ($creating && $partner->owner) {
            $this->sms->send($partner->owner->phone, __('partners.sms.invited', ['name' => $partner->name], $partner->owner->locale->value));
        }

        return $partner;
    }

    /** A partner applying by phone: waits for approval, its prices hidden till then. */
    public function register(array $data, string $phone): PartnerUser
    {
        return DB::transaction(function () use ($data, $phone) {
            $partner = Partner::query()->create([
                'name' => $data['company'],
                'voen' => $data['voen'] ?? null,
                'type' => $data['type'],
                'status' => PartnerStatus::Pending,
                'price_group_id' => PriceGroup::default()?->id,
                'address' => $data['address'] ?? null,
            ]);

            return PartnerUser::query()->create([
                'partner_id' => $partner->id,
                'name' => $data['name'],
                'phone' => $phone,
                'role' => PartnerRole::Owner,
                'locale' => $data['locale'] ?? 'az',
            ]);
        });
    }
}
