<?php

namespace App\Actions\Reports;

use App\Enums\Fulfilment;
use App\Enums\OrderStatus;
use App\Models\Order;
use App\Support\Reports\Period;
use Illuminate\Database\Eloquent\Builder;

/**
 * Sales for a period by delivery day, the way the dashboard counts them: money and orders of everything not
 * cancelled (in work too — it is booked), the delivered part of it, and the cancelled aside with their reasons;
 * then the same money by day, retail/wholesale, source, payment method and delivery zone.
 */
class SalesReport
{
    public function handle(Period $period): array
    {
        $orders = fn (): Builder => Order::query()->whereBetween('delivery_date', [$period->fromDate(), $period->toDate()]);
        $sums = 'count(*) as orders, coalesce(sum(total), 0) as revenue';

        $totals = $orders()->notCancelled()->selectRaw($sums.', coalesce(sum(items_total), 0) as items,
            coalesce(sum(delivery_price + slot_price), 0) as delivery, coalesce(sum(discount), 0) as discount')->toBase()->first();
        $delivered = $orders()->where('status', OrderStatus::Delivered->value)->selectRaw($sums)->toBase()->first();
        $cancelled = $orders()->where('status', OrderStatus::Cancelled->value)->selectRaw($sums)->toBase()->first();
        $count = (int) $totals->orders;

        $byDay = $orders()->notCancelled()->selectRaw("delivery_date::date as day, {$sums}")->groupBy('day')->toBase()->get()->keyBy(fn ($r) => (string) $r->day);
        $cancelledByDay = $orders()->where('status', OrderStatus::Cancelled->value)->selectRaw('delivery_date::date as day, count(*) as orders')
            ->groupBy('day')->toBase()->pluck('orders', 'day');

        return [
            'summary' => [
                'orders' => $count,
                'revenue' => (int) $totals->revenue,
                'average' => $count > 0 ? intdiv((int) $totals->revenue, $count) : 0,
                'items' => (int) $totals->items,
                'delivery' => (int) $totals->delivery,
                'discount' => (int) $totals->discount,
                'delivered' => ['orders' => (int) $delivered->orders, 'revenue' => (int) $delivered->revenue],
                'cancelled' => ['orders' => (int) $cancelled->orders, 'revenue' => (int) $cancelled->revenue],
            ],
            'days' => array_map(fn (string $day) => [
                'date' => $day,
                'orders' => (int) ($byDay[$day]->orders ?? 0),
                'revenue' => (int) ($byDay[$day]->revenue ?? 0),
                'cancelled' => (int) ($cancelledByDay[$day] ?? 0),
            ], $period->days()),
            'kinds' => $this->rows($orders()->notCancelled()
                ->selectRaw("case when partner_id is null then 'retail' else 'wholesale' end as key, {$sums}")->groupBy('key')),
            'sources' => $this->rows($orders()->notCancelled()->selectRaw("source as key, {$sums}")->groupBy('key')),
            'payment_methods' => $this->rows($orders()->notCancelled()->leftJoin('payment_methods', 'payment_methods.id', '=', 'orders.payment_method_id')
                ->selectRaw("orders.payment_method_id as key, min(payment_methods.name::text) as name, {$sums}")->groupBy('orders.payment_method_id')),
            // Pickup is one row of its own; a zone by its name as it was when ordered.
            'zones' => $this->rows($orders()->notCancelled()
                ->selectRaw("case when fulfilment = '".Fulfilment::Pickup->value."' then 'pickup' else coalesce(delivery_zone_id::text, 'none') end as key,
                    max(zone_name::text) filter (where fulfilment != '".Fulfilment::Pickup->value."') as name, {$sums}")
                ->groupByRaw('1')),
            'cancel_reasons' => $orders()->where('status', OrderStatus::Cancelled->value)
                ->selectRaw("coalesce(nullif(trim(cancel_reason), ''), '—') as reason, {$sums}")->groupBy('reason')
                ->orderByDesc('orders')->toBase()->get()
                ->map(fn ($r) => ['reason' => $r->reason, 'orders' => (int) $r->orders, 'revenue' => (int) $r->revenue])->all(),
        ];
    }

    /** Grouped money, the biggest first; a `name` stored as translations comes back decoded (null when there is none). */
    private function rows(Builder $query): array
    {
        return $query->orderByDesc('revenue')->toBase()->get()->map(fn ($r) => [
            'key' => $r->key,
            'name' => isset($r->name) ? json_decode($r->name, true) : null,
            'orders' => (int) $r->orders,
            'revenue' => (int) $r->revenue,
        ])->all();
    }

    /** The sheet: the summary, then each breakdown under its heading, a blank line between them. */
    public function csv(array $data, ReportText $text): array
    {
        $s = $data['summary'];
        $head = [__('reports.columns.name'), __('reports.columns.orders'), __('reports.columns.revenue')];
        $rows = [
            [__('reports.sales.summary')],
            [__('reports.sales.orders'), $s['orders']],
            [__('reports.sales.revenue'), $text->money($s['revenue'])],
            [__('reports.sales.average'), $text->money($s['average'])],
            [__('reports.sales.items'), $text->money($s['items'])],
            [__('reports.sales.delivery'), $text->money($s['delivery'])],
            [__('reports.sales.discount'), $text->money($s['discount'])],
            [__('reports.sales.delivered'), $s['delivered']['orders'], $text->money($s['delivered']['revenue'])],
            [__('reports.sales.cancelled'), $s['cancelled']['orders'], $text->money($s['cancelled']['revenue'])],
            [],
            [__('reports.sales.by_day')],
            [__('reports.columns.date'), __('reports.columns.orders'), __('reports.columns.revenue'), __('reports.columns.cancelled')],
        ];
        foreach ($data['days'] as $day) {
            $rows[] = [$text->date($day['date']), $day['orders'], $text->money($day['revenue']), $day['cancelled']];
        }

        $section = function (string $title, array $list, callable $label) use (&$rows, $head, $text) {
            $rows[] = [];
            $rows[] = [$title];
            $rows[] = $head;
            foreach ($list as $row) {
                $rows[] = [$label($row), $row['orders'], $text->money($row['revenue'])];
            }
        };
        $section(__('reports.sales.by_kind'), $data['kinds'], fn ($r) => __('reports.kinds.'.$r['key']));
        $section(__('reports.sales.by_source'), $data['sources'], fn ($r) => __('reports.sources.'.$r['key']));
        $section(__('reports.sales.by_payment'), $data['payment_methods'], fn ($r) => $text->name($r['name']));
        $section(__('reports.sales.by_zone'), $data['zones'], fn ($r) => $r['key'] === 'pickup' ? __('reports.pickup') : $text->name($r['name']));
        $section(__('reports.sales.cancel_reasons'), $data['cancel_reasons'], fn ($r) => $r['reason']);

        return $rows;
    }
}
