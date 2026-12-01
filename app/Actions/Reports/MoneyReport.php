<?php

namespace App\Actions\Reports;

use App\Enums\PaymentStatus;
use App\Support\Reports\Period;
use Illuminate\Support\Facades\DB;

/**
 * The money taken in a period, to check the till: payments for orders (the courier's cash, later the bank) by the
 * day they were marked paid, and partners' payments by the day the partner paid (`paid_on`) — counted once, as the
 * partner payment, not again as its shares over the orders. By day, by payment method and by who took the money.
 */
class MoneyReport
{
    public function handle(Period $period): array
    {
        $day = Period::shopDaySql('p.paid_at');
        $orders = DB::table('payments as p')
            ->whereIn('p.status', [PaymentStatus::Paid->value, PaymentStatus::PartiallyRefunded->value])
            ->whereNull('p.partner_payment_id')
            ->where('p.paid_at', '>=', $period->startsAt())->where('p.paid_at', '<', $period->endsAt())
            ->selectRaw("'order' as kind, {$day} as day, p.payment_method_id, p.received_by, p.amount");
        $partners = DB::table('partner_payments as p')
            ->whereBetween('p.paid_on', [$period->fromDate(), $period->toDate()])
            ->selectRaw("'partner' as kind, p.paid_on as day, p.payment_method_id, p.received_by, p.amount");
        $all = DB::query()->fromSub($orders->unionAll($partners), 'm');

        $byDay = (clone $all)->groupBy('day', 'kind')->selectRaw('day, kind, sum(amount) as amount, count(*) as count')->get()
            ->groupBy(fn ($r) => (string) $r->day);
        $days = array_map(function (string $date) use ($byDay) {
            $rows = collect($byDay[$date] ?? []);
            $sum = fn (string $kind) => (int) $rows->where('kind', $kind)->sum('amount');

            return ['date' => $date, 'orders' => $sum('order'), 'partners' => $sum('partner'), 'total' => $sum('order') + $sum('partner'),
                'count' => (int) $rows->sum('count')];
        }, $period->days());

        $methods = (clone $all)->leftJoin('payment_methods', 'payment_methods.id', '=', 'm.payment_method_id')
            ->groupBy('m.payment_method_id')
            ->selectRaw('m.payment_method_id as id, min(payment_methods.name::text) as name, sum(m.amount) as amount, count(*) as count')
            ->orderByDesc('amount')->get()
            ->map(fn ($r) => ['id' => $r->id !== null ? (int) $r->id : null, 'name' => $r->name ? json_decode($r->name, true) : null, 'amount' => (int) $r->amount, 'count' => (int) $r->count])->all();

        // Nobody: taken without a person, as a bank will.
        $people = (clone $all)->leftJoin('users', 'users.id', '=', 'm.received_by')
            ->groupBy('m.received_by')
            ->selectRaw('m.received_by as id, min(users.name) as name, sum(m.amount) as amount, count(*) as count')
            ->orderByDesc('amount')->get()
            ->map(fn ($r) => ['id' => $r->id !== null ? (int) $r->id : null, 'name' => $r->name, 'amount' => (int) $r->amount, 'count' => (int) $r->count])->all();

        $orders = array_sum(array_column($days, 'orders'));
        $partnerSum = array_sum(array_column($days, 'partners'));

        return [
            'summary' => ['total' => $orders + $partnerSum, 'orders' => $orders, 'partners' => $partnerSum, 'count' => array_sum(array_column($days, 'count'))],
            'days' => $days,
            'methods' => $methods,
            'people' => $people,
        ];
    }

    public function csv(array $data, ReportText $text): array
    {
        $rows = [
            [__('reports.money.by_day')],
            [__('reports.columns.date'), __('reports.money.orders'), __('reports.money.partners'), __('reports.columns.total'), __('reports.money.count')],
        ];
        foreach ($data['days'] as $d) {
            $rows[] = [$text->date($d['date']), $text->money($d['orders']), $text->money($d['partners']), $text->money($d['total']), $d['count']];
        }
        $s = $data['summary'];
        $rows[] = [__('reports.columns.total'), $text->money($s['orders']), $text->money($s['partners']), $text->money($s['total']), $s['count']];

        foreach (['methods' => 'by_method', 'people' => 'by_person'] as $key => $title) {
            $rows[] = [];
            $rows[] = [__('reports.money.'.$title)];
            $rows[] = [__('reports.columns.name'), __('reports.columns.amount'), __('reports.money.count')];
            foreach ($data[$key] as $r) {
                $name = $key === 'people' ? ($r['name'] ?? __('reports.money.nobody')) : $text->name($r['name']);
                $rows[] = [$name, $text->money($r['amount']), $r['count']];
            }
        }

        return $rows;
    }
}
