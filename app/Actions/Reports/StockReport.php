<?php

namespace App\Actions\Reports;

use App\Enums\StockMovementReason;
use App\Support\Reports\Period;
use Illuminate\Support\Facades\DB;

/**
 * Where the stems went in a period, per stock item: what was there at the start, what came in, what orders took
 * (net: given back is taken off), what was written off (wilted, damaged, cancelled orders), what a count found
 * (+/−), and what was left at the end. Movements count by when they happened (orders take their flowers once ready),
 * not by delivery day. Reservations are not movements, so they are not here. Items without movements and with
 * nothing at the start are left out.
 */
class StockReport
{
    public function handle(Period $period): array
    {
        $in = fn (StockMovementReason $reason) => "coalesce(sum(m.quantity) filter (where m.reason = '{$reason->value}' and m.created_at >= ?), 0)";

        $rows = DB::select("
            select i.id, i.name, i.kind, i.unit, i.sku, i.is_active,
                coalesce(sum(m.quantity) filter (where m.created_at < ?), 0) as opening,
                {$in(StockMovementReason::Receipt)} as receipt,
                {$in(StockMovementReason::Order)} as orders,
                {$in(StockMovementReason::WriteOff)} as write_off,
                {$in(StockMovementReason::Count)} as count
            from stock_items i
            join stock_movements m on m.stock_item_id = i.id and m.created_at < ?
            group by i.id
            order by i.kind, i.name
        ", [...array_fill(0, 5, $period->startsAt()), $period->endsAt()]);

        $items = collect($rows)->map(function ($r) {
            $opening = (int) $r->opening;
            $receipt = (int) $r->receipt;
            $orders = -(int) $r->orders;
            $writeOff = -(int) $r->write_off;
            $count = (int) $r->count;

            return [
                'id' => (int) $r->id, 'name' => $r->name, 'kind' => $r->kind, 'unit' => $r->unit, 'sku' => $r->sku, 'is_active' => (bool) $r->is_active,
                'opening' => $opening, 'receipt' => $receipt, 'orders' => $orders, 'write_off' => $writeOff, 'count' => $count,
                'closing' => $opening + $receipt - $orders - $writeOff + $count,
            ];
        })->filter(fn ($i) => $i['opening'] !== 0 || $i['receipt'] !== 0 || $i['orders'] !== 0 || $i['write_off'] !== 0 || $i['count'] !== 0)->values();

        return ['items' => $items->all()];
    }

    public function csv(array $data, ReportText $text): array
    {
        $rows = [[
            __('reports.columns.sku'), __('reports.columns.name'), __('reports.columns.kind'), __('reports.columns.unit'),
            __('reports.stock.opening'), __('reports.stock.receipt'), __('reports.stock.orders'), __('reports.stock.write_off'),
            __('reports.stock.count'), __('reports.stock.closing'),
        ]];
        foreach ($data['items'] as $i) {
            $rows[] = [
                $i['sku'] ?? '', $i['name'], __('reports.stock_kinds.'.$i['kind']), __('reports.units.'.$i['unit']),
                $i['opening'], $i['receipt'], $i['orders'], $i['write_off'], $i['count'], $i['closing'],
            ];
        }

        return $rows;
    }
}
