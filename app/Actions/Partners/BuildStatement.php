<?php

namespace App\Actions\Partners;

use App\Enums\OrderStatus;
use App\Enums\PaymentStatus;
use App\Models\Order;
use App\Models\Partner;
use App\Models\PartnerPayment;
use App\Models\Payment;
use App\Support\SiteSettings;
use App\Support\Translations;
use Carbon\CarbonImmutable;
use Illuminate\Support\Collection;

/**
 * The partner's money, as a reconciliation statement (üzləşmə aktı) for a period: what it owed at the start, every
 * delivered order (it owes from delivery: debit) and every payment (credit) in the period with the balance after
 * each, the totals, and what it owes at the end. A positive balance is the partner's debt; a negative one, money
 * paid ahead of deliveries.
 *
 * Payments are the money brought to the partner's account (by `paid_on`) and the money a courier took for one of
 * its orders (by the day it was received); shares of an account payment are not counted twice. Days are the shop's.
 */
class BuildStatement
{
    public function __construct(private SiteSettings $settings) {}

    /** @return array<string, mixed> */
    public function handle(Partner $partner, string $from, string $to, string $locale): array
    {
        $label = fn (string $key, array $replace = []) => __("statement.{$key}", $replace, $locale);
        $entries = $this->entries($partner, $locale, $label);

        $opening = $entries->filter(fn (array $e) => $e['date'] < $from)->sum(fn (array $e) => $e['debit'] - $e['credit']);
        $balance = $opening;
        $rows = $entries->filter(fn (array $e) => $e['date'] >= $from && $e['date'] <= $to)->values()
            ->map(function (array $e) use (&$balance) {
                $balance += $e['debit'] - $e['credit'];

                return [...$e, 'balance' => $balance];
            })->all();
        $debit = array_sum(array_column($rows, 'debit'));
        $credit = array_sum(array_column($rows, 'credit'));
        $closing = $opening + $debit - $credit;

        $shop = $this->settings->group('shop');
        $seller = $shop['legal_name'] ?: Translations::pick($shop['name'], $locale);
        $toDate = CarbonImmutable::parse($to)->format('d.m.Y');

        return [
            'locale' => $locale,
            'title' => $label('title'),
            'period' => $label('period', ['from' => CarbonImmutable::parse($from)->format('d.m.Y'), 'to' => $toDate]),
            'from' => $from,
            'to' => $to,
            'seller' => ['name' => $seller, 'voen' => $shop['voen']],
            'buyer' => ['name' => $partner->name, 'voen' => $partner->voen],
            'opening' => $opening,
            'rows' => $rows,
            'debit' => $debit,
            'credit' => $credit,
            'closing' => $closing,
            'result' => match (true) {
                $closing > 0 => $label('result_debt', ['buyer' => $partner->name, 'seller' => $seller, 'date' => $toDate, 'sum' => $this->money($closing)]),
                $closing < 0 => $label('result_advance', ['buyer' => $partner->name, 'seller' => $seller, 'date' => $toDate, 'sum' => $this->money(-$closing)]),
                default => $label('result_none', ['date' => $toDate]),
            },
            'labels' => __('statement', [], $locale),
        ];
    }

    /** @return Collection<int, array{date: string, kind: string, order_id: ?int, text: string, debit: int, credit: int}> */
    private function entries(Partner $partner, string $locale, callable $label): Collection
    {
        $zone = config('app.shop_timezone');
        $day = fn ($moment) => CarbonImmutable::parse($moment)->setTimezone($zone)->toDateString();

        $orders = Order::query()->where('partner_id', $partner->id)->where('status', OrderStatus::Delivered->value)->whereNotNull('delivered_at')
            ->get(['id', 'number', 'total', 'delivered_at'])
            ->map(fn (Order $o) => [
                'date' => $day($o->delivered_at), 'kind' => 'order', 'order_id' => $o->id,
                'text' => $label('order_line', ['number' => $o->number]), 'debit' => $o->total, 'credit' => 0,
            ]);

        $brought = PartnerPayment::query()->where('partner_id', $partner->id)->with('method')->get()
            ->map(fn (PartnerPayment $p) => [
                'date' => $p->paid_on->toDateString(), 'kind' => 'payment', 'order_id' => null,
                'text' => $this->paymentText($p->method?->getTranslations('name'), $p->note, $locale, $label), 'debit' => 0, 'credit' => $p->amount,
            ]);

        $taken = Payment::query()->whereNull('partner_payment_id')->where('status', PaymentStatus::Paid->value)
            ->whereHas('order', fn ($q) => $q->where('partner_id', $partner->id))
            ->with(['order:id,number', 'method'])->get()
            ->map(fn (Payment $p) => [
                'date' => $day($p->paid_at ?? $p->updated_at), 'kind' => 'payment', 'order_id' => $p->order_id,
                'text' => $this->paymentText($p->method?->getTranslations('name'), $label('for_order', ['number' => $p->order?->number]), $locale, $label),
                'debit' => 0, 'credit' => $p->amount,
            ]);

        // By day; on a day, what was delivered before what was paid.
        return $orders->concat($brought)->concat($taken)
            ->sort(fn (array $a, array $b) => [$a['date'], $a['kind'] === 'order' ? 0 : 1] <=> [$b['date'], $b['kind'] === 'order' ? 0 : 1])
            ->values();
    }

    private function paymentText(?array $method, ?string $note, string $locale, callable $label): string
    {
        return implode(', ', array_filter([$label('payment'), Translations::pick($method, $locale), $note]));
    }

    private function money(int $qepik): string
    {
        return number_format($qepik / 100, 2, ',', ' ').' ₼';
    }
}
