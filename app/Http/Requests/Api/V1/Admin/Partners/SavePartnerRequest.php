<?php

namespace App\Http\Requests\Api\V1\Admin\Partners;

use App\Enums\Locale;
use App\Enums\PartnerType;
use App\Enums\Permission;
use App\Models\Partner;
use App\Rules\AzPhone;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/**
 * A partner and its owner: the company (name, VÖEN, type, address, manager, note), its terms (price group, credit
 * limit — null: no credit, days to pay) and the person who signs in.
 */
class SavePartnerRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->can(Permission::PartnersManage->value);
    }

    public function rules(): array
    {
        /** @var Partner|null $partner */
        $partner = $this->route('partner');
        $on = fn (string $rule) => $partner ? 'sometimes' : $rule;

        return [
            'name' => [$on('required'), 'string', 'max:150'],
            'voen' => ['sometimes', 'nullable', 'digits:10', Rule::unique('partners', 'voen')->ignore($partner)],
            'type' => [$on('required'), Rule::enum(PartnerType::class)],
            'address' => ['sometimes', 'nullable', 'string', 'max:255'],
            'note' => ['sometimes', 'nullable', 'string', 'max:5000'],
            'manager_id' => ['sometimes', 'nullable', 'integer', Rule::exists('users', 'id')->whereNull('deleted_at')],
            'price_group_id' => ['sometimes', 'nullable', 'integer', Rule::exists('price_groups', 'id')],
            'credit_limit' => ['sometimes', 'nullable', 'integer', 'min:0', 'max:1000000000'],
            'payment_days' => ['sometimes', 'integer', 'between:0,365'],
            'owner' => [$on('required'), 'array'],
            'owner.name' => ['required_with:owner', 'string', 'max:100'],
            'owner.phone' => ['required_with:owner', new AzPhone, Rule::unique('partner_users', 'phone')->ignore($partner?->owner)],
            'owner.locale' => ['sometimes', Rule::enum(Locale::class)],
        ];
    }

    public function attributes(): array
    {
        return [
            'name' => __('partners.fields.name'),
            'voen' => __('partners.fields.voen'),
            'owner.name' => __('partners.fields.owner_name'),
            'owner.phone' => __('partners.fields.owner_phone'),
            'price_group_id' => __('partners.fields.price_group_id'),
            'credit_limit' => __('partners.fields.credit_limit'),
            'payment_days' => __('partners.fields.payment_days'),
        ];
    }
}
