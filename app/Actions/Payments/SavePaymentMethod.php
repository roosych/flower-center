<?php

namespace App\Actions\Payments;

use App\Models\PaymentMethod;
use App\Payments\PaymentGateways;
use App\Support\Translations;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Creates or changes a payment method. Settings keep only the gateway's own fields; an empty secret keeps
 * the stored one, a new gateway starts from clean settings. The checkout always keeps one method switched on.
 */
class SavePaymentMethod
{
    public function __construct(private PaymentGateways $gateways) {}

    public function handle(PaymentMethod $method, array $data): PaymentMethod
    {
        return DB::transaction(function () use ($method, $data) {
            $previous = $method->exists ? $method->gateway : null;
            $method->fill(collect($data)->only(['gateway', 'is_active'])->all());
            foreach (['name', 'description'] as $field) {
                if (array_key_exists($field, $data)) {
                    $method->setTranslations($field, Translations::clean($data[$field]));
                }
            }

            if (array_key_exists('settings', $data) || $previous !== $method->gateway) {
                $stored = $previous === $method->gateway ? ($method->settings ?? []) : [];
                $sent = (array) ($data['settings'] ?? []);
                $settings = [];
                foreach ($this->gateways->get($method->gateway)->fields() as $field) {
                    $value = $sent[$field->key] ?? null;
                    $settings[$field->key] = $field->isSecret() && ($value === null || $value === '') ? ($stored[$field->key] ?? null) : $value;
                }
                $method->settings = array_filter($settings, fn ($value) => $value !== null && $value !== '');
            }

            $method->save();
            self::ensureOneActive();

            return $method;
        });
    }

    public function delete(PaymentMethod $method): void
    {
        DB::transaction(function () use ($method) {
            $method->delete();
            self::ensureOneActive();
        });
    }

    /** Without an active method nobody could check out. */
    private static function ensureOneActive(): void
    {
        if (! PaymentMethod::query()->where('is_active', true)->exists()) {
            throw ValidationException::withMessages(['is_active' => __('admin.payments.one_active')]);
        }
    }
}
