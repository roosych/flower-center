<?php

namespace App\Actions\Reports;

use App\Enums\OrderStatus;
use App\Support\Reports\Period;
use Illuminate\Support\Facades\DB;

/**
 * What sold in a period (orders not cancelled, by delivery day): per product how many, in how many orders, the money
 * and how much of it went in discounts (the sale or the partner's group, `base_price` against `unit_price`). Names
 * are the latest snapshot in an order line, so a renamed or deleted product still reads as it was sold.
 */
class ProductsReport
{
    public function handle(Period $period): array
    {
        // A line whose product was deleted for good keeps its name: those group by the name.
        $key = "coalesce(order_items.product_id::text, 'name:' || (order_items.name->>'az'))";

        $rows = DB::table('order_items')->join('orders', 'orders.id', '=', 'order_items.order_id')
            ->where('orders.status', '!=', OrderStatus::Cancelled->value)
            ->whereBetween('orders.delivery_date', [$period->fromDate(), $period->toDate()])
            ->groupByRaw($key)
            ->selectRaw("{$key} as key, min(order_items.product_id) as product_id, max(order_items.id) as last_line,
                sum(order_items.quantity) as quantity, count(distinct order_items.order_id) as orders,
                sum(order_items.total) as revenue, sum(order_items.base_price * order_items.quantity) as full_price,
                sum(case when order_items.unit_price < order_items.base_price then order_items.quantity else 0 end) as on_sale")
            ->orderByDesc('revenue')->get();

        $lines = DB::table('order_items')->whereIn('id', $rows->pluck('last_line'))->get(['id', 'name', 'type'])->keyBy('id');
        $skus = DB::table('products')->whereIn('id', $rows->pluck('product_id')->filter())->pluck('sku', 'id');

        $items = $rows->map(function ($row) use ($lines, $skus) {
            $line = $lines[$row->last_line];

            return [
                'product_id' => $row->product_id !== null ? (int) $row->product_id : null,
                'sku' => $row->product_id !== null ? ($skus[$row->product_id] ?? null) : null,
                'name' => json_decode($line->name, true),
                'type' => $line->type,
                'quantity' => (int) $row->quantity,
                'orders' => (int) $row->orders,
                'revenue' => (int) $row->revenue,
                'discount' => max(0, (int) $row->full_price - (int) $row->revenue),
                'on_sale' => (int) $row->on_sale,
            ];
        })->values();

        return [
            'summary' => [
                'products' => $items->count(),
                'quantity' => $items->sum('quantity'),
                'revenue' => $items->sum('revenue'),
                'discount' => $items->sum('discount'),
            ],
            'items' => $items->all(),
        ];
    }

    public function csv(array $data, ReportText $text): array
    {
        $rows = [[
            __('reports.columns.sku'), __('reports.columns.name'), __('reports.columns.type'), __('reports.columns.quantity'),
            __('reports.columns.orders'), __('reports.columns.revenue'), __('reports.columns.discount'), __('reports.columns.on_sale'),
        ]];
        foreach ($data['items'] as $item) {
            $rows[] = [
                $item['sku'] ?? '', $text->name($item['name']), __('reports.types.'.$item['type']), $item['quantity'],
                $item['orders'], $text->money($item['revenue']), $text->money($item['discount']), $item['on_sale'],
            ];
        }
        $s = $data['summary'];
        $rows[] = [__('reports.columns.total'), '', '', $s['quantity'], '', $text->money($s['revenue']), $text->money($s['discount']), ''];

        return $rows;
    }
}
