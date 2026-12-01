<?php

namespace App\Payments\Contracts;

use App\Payments\Data\Charge;
use App\Payments\Data\GatewayField;
use App\Payments\Data\PaymentResult;
use Illuminate\Http\Request;

/**
 * One way the shop takes money: cash to the courier, a bank's acquiring, a payment provider.
 * Orders talk only to this interface, so a bank is added or swapped by writing one class,
 * listing it in config/payments.php and choosing it on a payment method in the panel.
 *
 * Amounts are in qəpik. A gateway keeps no state: the method's settings (keys, merchant id)
 * are handed over with `withSettings()`, the payment's own data with each call.
 */
interface PaymentGateway
{
    /** Stable code stored on the payment method: "cash", later e.g. "kapitalbank". */
    public function code(): string;

    /** Its name in the panel's language. */
    public function name(): string;

    /** Online: the customer pays on the bank's page before delivery. Offline: the courier collects. */
    public function isOnline(): bool;

    /** @return list<GatewayField> what the owner fills in for it (merchant id, secret key, test mode…) */
    public function fields(): array;

    /** A copy that works with these settings. */
    public function withSettings(array $settings): static;

    /** Start taking the money: online gateways give the page to send the customer to. */
    public function charge(Charge $charge): PaymentResult;

    /** Where the payment is now, asked of the bank; null when the gateway cannot tell (cash). */
    public function status(string $reference): ?PaymentResult;

    /** Give money back, all of it or a part. */
    public function refund(string $reference, int $amount): PaymentResult;

    /** The bank's notification about a payment; null when it is not valid (wrong signature, not ours). */
    public function webhook(Request $request): ?PaymentResult;
}
