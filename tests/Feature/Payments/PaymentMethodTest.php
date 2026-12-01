<?php

namespace Tests\Feature\Payments;

use App\Enums\PaymentStatus;
use App\Enums\Permission;
use App\Models\PaymentMethod;
use App\Payments\Data\Charge;
use App\Payments\Data\GatewayField;
use App\Payments\Data\PaymentResult;
use App\Payments\Gateways\Gateway;
use App\Payments\PaymentGateways;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class PaymentMethodTest extends TestCase
{
    use RefreshDatabase;

    private const ALL = [Permission::PaymentsView, Permission::PaymentsManage];

    protected function setUp(): void
    {
        parent::setUp();
        config(['payments.gateways.testbank' => TestBankGateway::class]);
    }

    public function test_payment_methods_need_permission(): void
    {
        $this->actingAsStaff(Permission::PaymentsView);

        $this->getJson('/api/v1/admin/payment-methods')->assertOk();
        $this->postJson('/api/v1/admin/payment-methods', ['name' => ['az' => 'Kart'], 'gateway' => 'cash'])->assertForbidden();
    }

    public function test_the_shop_starts_with_cash_and_the_checkout_offers_it(): void
    {
        $this->actingAsStaff(...self::ALL);

        $this->getJson('/api/v1/admin/payment-methods')->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.gateway', 'cash')
            ->assertJsonPath('data.0.is_online', false);
        $this->getJson('/api/v1/store/payment-methods?locale=ru')->assertOk()
            ->assertJsonPath('data.0.name', 'Наличными')
            ->assertJsonPath('data.0.description', 'Курьеру при получении');
    }

    public function test_gateways_list_their_settings(): void
    {
        $this->actingAsStaff(...self::ALL);

        $this->getJson('/api/v1/admin/payment-methods/gateways')->assertOk()
            ->assertJsonPath('data.0.code', 'cash')
            ->assertJsonPath('data.1.code', 'testbank')
            ->assertJsonPath('data.1.is_online', true)
            ->assertJsonPath('data.1.fields.1.type', 'secret');
    }

    public function test_an_online_method_keeps_its_secret_encrypted_and_hidden(): void
    {
        $this->actingAsStaff(...self::ALL);

        $this->postJson('/api/v1/admin/payment-methods', ['name' => ['az' => 'Kartla'], 'gateway' => 'testbank', 'settings' => ['merchant' => 'M1']])
            ->assertUnprocessable()->assertJsonValidationErrors('settings.secret');
        $this->postJson('/api/v1/admin/payment-methods', ['name' => ['az' => 'Kartla'], 'gateway' => 'testbank', 'settings' => ['merchant' => 'M1', 'secret' => 's3cr3t', 'mode' => 'live']])
            ->assertUnprocessable()->assertJsonValidationErrors('settings.mode');

        $id = $this->postJson('/api/v1/admin/payment-methods', [
            'name' => ['az' => 'Kartla onlayn', 'ru' => 'Картой онлайн'], 'gateway' => 'testbank',
            'settings' => ['merchant' => 'M1', 'secret' => 's3cr3t', 'mode' => 'test', 'junk' => 'x'],
        ])->assertCreated()
            ->assertJsonPath('data.settings.merchant', 'M1')
            ->assertJsonPath('data.settings.secret', null)
            ->assertJsonPath('data.secrets_set', ['secret'])
            ->assertJsonPath('data.position', 2)
            ->json('data.id');

        // Stored encrypted, without fields the gateway does not know.
        $this->assertStringNotContainsString('s3cr3t', DB::table('payment_methods')->where('id', $id)->value('settings'));
        $this->assertSame(['merchant' => 'M1', 'secret' => 's3cr3t', 'mode' => 'test'], PaymentMethod::find($id)->settings);

        // An empty secret keeps the stored one.
        $this->patchJson("/api/v1/admin/payment-methods/{$id}", ['settings' => ['merchant' => 'M2', 'secret' => '', 'mode' => 'test']])->assertOk();
        $this->assertSame('s3cr3t', PaymentMethod::find($id)->settings['secret']);
        $this->assertSame('M2', PaymentMethod::find($id)->settings['merchant']);

        // The gateway works with the method's keys.
        $result = PaymentMethod::find($id)->paymentGateway()->charge(new Charge(12000, 'P-1', 'Order 1'));
        $this->assertSame(PaymentStatus::Pending, $result->status);
        $this->assertSame('https://bank.test/pay/M2/P-1', $result->redirectUrl);

        // Secrets never reach the activity log.
        $this->assertStringNotContainsString('s3cr3t', (string) DB::table('activity_log')->pluck('properties')->implode(' '));
    }

    public function test_one_method_always_stays_on(): void
    {
        $this->actingAsStaff(...self::ALL);
        $cash = PaymentMethod::query()->value('id');

        $this->patchJson("/api/v1/admin/payment-methods/{$cash}", ['is_active' => false])->assertUnprocessable()->assertJsonValidationErrors('is_active');
        $this->deleteJson("/api/v1/admin/payment-methods/{$cash}")->assertUnprocessable();
        $this->assertTrue(PaymentMethod::find($cash)->is_active);

        $card = $this->postJson('/api/v1/admin/payment-methods', ['name' => ['az' => 'Kart'], 'gateway' => 'testbank', 'settings' => ['merchant' => 'M', 'secret' => 'S']])->json('data.id');
        $this->patchJson("/api/v1/admin/payment-methods/{$cash}", ['is_active' => false])->assertOk();
        $this->getJson('/api/v1/store/payment-methods')->assertJsonCount(1, 'data')->assertJsonPath('data.0.id', $card)->assertJsonPath('data.0.is_online', true);

        $this->postJson('/api/v1/admin/payment-methods/reorder', ['ids' => [$card, $cash]])->assertNoContent();
        $this->getJson('/api/v1/admin/payment-methods')->assertJsonPath('data.0.id', $card);
    }

    public function test_switching_the_gateway_drops_the_old_keys(): void
    {
        $this->actingAsStaff(...self::ALL);
        $id = $this->postJson('/api/v1/admin/payment-methods', ['name' => ['az' => 'Kart'], 'gateway' => 'testbank', 'settings' => ['merchant' => 'M', 'secret' => 'S']])->json('data.id');

        $this->patchJson("/api/v1/admin/payment-methods/{$id}", ['gateway' => 'cash'])->assertOk()->assertJsonPath('data.gateway', 'cash');
        $this->assertSame([], PaymentMethod::find($id)->settings);
        // Back to the bank: its keys must be entered again.
        $this->patchJson("/api/v1/admin/payment-methods/{$id}", ['gateway' => 'testbank'])->assertUnprocessable()->assertJsonValidationErrors(['settings.merchant', 'settings.secret']);
        $this->postJson('/api/v1/admin/payment-methods', ['name' => ['az' => 'X'], 'gateway' => 'nope'])->assertUnprocessable()->assertJsonValidationErrors('gateway');
    }

    public function test_cash_waits_for_the_courier(): void
    {
        $cash = app(PaymentGateways::class)->get('cash');

        $charge = $cash->charge(new Charge(5000, 'P-2', 'Order 2'));
        $this->assertSame(PaymentStatus::Pending, $charge->status);
        $this->assertNull($charge->redirectUrl);
        $this->assertNull($cash->status('P-2'));
        $this->assertSame(PaymentStatus::Refunded, $cash->refund('P-2', 5000)->status);
    }
}

/** A pretend bank: a merchant id, a secret and a mode, and a payment page per charge. */
class TestBankGateway extends Gateway
{
    public function code(): string
    {
        return 'testbank';
    }

    public function name(): string
    {
        return 'Test bank';
    }

    public function isOnline(): bool
    {
        return true;
    }

    public function fields(): array
    {
        return [
            new GatewayField('merchant', 'Merchant ID', required: true),
            new GatewayField('secret', 'Secret key', 'secret', required: true),
            new GatewayField('mode', 'Mode', 'select', options: ['test' => 'Test', 'production' => 'Production']),
        ];
    }

    public function charge(Charge $charge): PaymentResult
    {
        return new PaymentResult(PaymentStatus::Pending, "bank-{$charge->reference}", "https://bank.test/pay/{$this->setting('merchant')}/{$charge->reference}");
    }

    public function status(string $reference): ?PaymentResult
    {
        return new PaymentResult(PaymentStatus::Paid, $reference);
    }

    public function refund(string $reference, int $amount): PaymentResult
    {
        return new PaymentResult(PaymentStatus::Refunded, $reference, amount: $amount);
    }
}
