<?php

namespace App\Http\Requests\Api\V1\Orders;

use App\Enums\Fulfilment;
use App\Enums\OrderSource;
use App\Rules\AzPhone;
use Illuminate\Validation\Rule;

/**
 * What an order is made of, the same for the storefront's checkout and the panel. Staff also set the source,
 * a discount, a note for the team and who makes and drives it. Phones in E.164 (+994…), money in qəpik.
 */
class OrderRules
{
    /** How far ahead the site takes an order: the days it offers (`/store/delivery/days` gives up to 60). */
    public const SITE_DAYS_AHEAD = 60;

    public static function rules(bool $staff, bool $editing = false): array
    {
        return [
            // A partner's order: the partner is the customer (`customer` may give another contact's phone).
            ...($staff ? ['partner_id' => ['sometimes', 'nullable', 'integer']] : []),
            'customer' => [$staff ? 'required_without:partner_id' : 'required', 'nullable', 'array'],
            'customer.name' => ['required_with:customer', 'nullable', 'string', 'max:100'],
            'customer.phone' => ['required_with:customer', 'nullable', new AzPhone],
            'customer.email' => ['nullable', 'email', 'max:255'],
            'recipient' => ['nullable', 'array'],
            'recipient.name' => ['nullable', 'string', 'max:100'],
            'recipient.phone' => ['nullable', 'required_if_accepted:address_from_recipient', new AzPhone],

            'fulfilment' => ['required', Rule::enum(Fulfilment::class)],
            'delivery_zone_id' => ['nullable', 'integer'],
            'lat' => ['nullable', 'numeric', 'between:-90,90', 'required_with:lng'],
            'lng' => ['nullable', 'numeric', 'between:-180,180', 'required_with:lat'],
            // "Ask the recipient": the address may be left out, the recipient's phone is then needed.
            'address_from_recipient' => ['sometimes', 'boolean'],
            'address' => [$staff ? 'nullable' : Rule::requiredIf(fn () => request()->input('fulfilment') === Fulfilment::Delivery->value && ! request()->boolean('address_from_recipient')), 'nullable', 'string', 'max:255'],
            'address_note' => ['nullable', 'string', 'max:255'],
            // The site: from today to as far as it shows days (60, DeliveryController::days) — not 2099.
            'delivery_date' => ['required', 'date_format:Y-m-d', ...($staff ? [] : [
                'after_or_equal:'.now(config('app.shop_timezone'))->toDateString(),
                'before_or_equal:'.now(config('app.shop_timezone'))->addDays(self::SITE_DAYS_AHEAD)->toDateString(),
            ])],
            'delivery_slot_id' => ['nullable', 'integer'],

            'items' => [$editing ? 'sometimes' : 'required', 'array', 'min:1', 'max:30'],
            'items.*.product_id' => ['required', 'integer'],
            'items.*.quantity' => ['sometimes', 'integer', $staff ? 'between:1,9999' : 'between:1,99'],
            'items.*.stems' => ['sometimes', 'nullable', 'integer', 'between:1,1001'],
            'items.*.stem_option_id' => ['sometimes', 'nullable', 'integer'],
            'items.*.packaging_id' => ['sometimes', 'nullable', 'integer'],
            // The mixed bouquet: its flowers, each with its height and stems.
            'items.*.flowers' => ['sometimes', 'array', 'max:30'],
            'items.*.flowers.*.product_id' => ['required', 'integer'],
            'items.*.flowers.*.stem_option_id' => ['sometimes', 'nullable', 'integer'],
            'items.*.flowers.*.stems' => ['required', 'integer', 'between:1,1001'],

            'card_text' => ['nullable', 'string', 'max:500'],
            'comment' => ['nullable', 'string', 'max:1000'],
            'send_photo' => ['sometimes', 'boolean'],
            'payment_method_id' => ['nullable', 'integer'],
            'locale' => ['sometimes', Rule::in(['az', 'ru'])],

            ...($staff ? [
                'source' => ['sometimes', Rule::enum(OrderSource::class)],
                'discount' => ['sometimes', 'integer', 'min:0', 'max:10000000'],
                'staff_note' => ['nullable', 'string', 'max:2000'],
                'notify' => ['sometimes', 'boolean'],
                'florist_id' => ['nullable', 'integer', Rule::exists('users', 'id')],
                'courier_id' => ['nullable', 'integer', Rule::exists('users', 'id')],
            ] : []),
        ];
    }

    public static function attributes(): array
    {
        return collect(['customer.name', 'customer.phone', 'customer.email', 'recipient.name', 'recipient.phone', 'address', 'delivery_date', 'delivery_slot_id', 'card_text', 'items'])
            ->mapWithKeys(fn ($field) => [$field => __('admin.orders.fields.'.str_replace('.', '_', $field))])
            ->all();
    }
}
