<?php

namespace App\Payments\Gateways;

use App\Payments\Contracts\PaymentGateway;
use App\Payments\Data\PaymentResult;
use Illuminate\Http\Request;

/** What most gateways share: holding their settings, and no settings or notifications unless they add them. */
abstract class Gateway implements PaymentGateway
{
    protected array $settings = [];

    public function fields(): array
    {
        return [];
    }

    public function withSettings(array $settings): static
    {
        $copy = clone $this;
        $copy->settings = $settings;

        return $copy;
    }

    public function webhook(Request $request): ?PaymentResult
    {
        return null;
    }

    protected function setting(string $key, mixed $default = null): mixed
    {
        return $this->settings[$key] ?? $default;
    }
}
