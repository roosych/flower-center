<?php

namespace App\Http\Resources\V1;

use App\Models\PaymentMethod;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A payment method for the panel. Secrets are never sent back: `settings` has them as null,
 * `secrets_set` lists the ones that are stored.
 *
 * @mixin PaymentMethod
 */
class PaymentMethodResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $gateway = $this->paymentGateway();
        $stored = $this->settings ?? [];
        $settings = [];
        $secrets = [];
        foreach ($gateway->fields() as $field) {
            $settings[$field->key] = $field->isSecret() ? null : ($stored[$field->key] ?? null);
            if ($field->isSecret() && filled($stored[$field->key] ?? null)) {
                $secrets[] = $field->key;
            }
        }

        return [
            'id' => $this->id,
            'gateway' => $this->gateway,
            'gateway_name' => $gateway->name(),
            'is_online' => $gateway->isOnline(),
            'name' => $this->getTranslations('name'),
            'description' => $this->getTranslations('description'),
            'is_active' => $this->is_active,
            'position' => $this->position,
            'settings' => (object) $settings,
            'secrets_set' => $secrets,
        ];
    }
}
