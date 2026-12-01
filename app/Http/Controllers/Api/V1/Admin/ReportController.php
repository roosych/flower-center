<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Actions\Reports\MoneyReport;
use App\Actions\Reports\ProductsReport;
use App\Actions\Reports\ReportText;
use App\Actions\Reports\SalesReport;
use App\Actions\Reports\StockReport;
use App\Enums\Permission;
use App\Http\Controllers\Controller;
use App\Support\Reports\Period;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * Reports for a period of shop days (`from`..`to`, by default this month, at most a year): sales, products, stock,
 * money. `format=csv` gives the same as a spreadsheet to download (UTF-8 with BOM, `;` — what Excel opens in ru/az).
 */
class ReportController extends Controller
{
    private const REPORTS = [
        'sales' => SalesReport::class,
        'products' => ProductsReport::class,
        'stock' => StockReport::class,
        'money' => MoneyReport::class,
    ];

    public function show(Request $request, string $report): JsonResponse|StreamedResponse
    {
        Gate::authorize(Permission::ReportsView->value);
        $data = $request->validate([
            'from' => ['nullable', 'date_format:Y-m-d', 'after_or_equal:2000-01-01'],
            'to' => ['nullable', 'date_format:Y-m-d', 'after_or_equal:from', 'before_or_equal:2100-12-31'],
            'format' => ['nullable', Rule::in(['json', 'csv'])],
        ]);
        $today = CarbonImmutable::now(config('app.shop_timezone'));
        $from = $data['from'] ?? $today->startOfMonth()->toDateString();
        $to = $data['to'] ?? max($today->toDateString(), $from);
        if (CarbonImmutable::parse($from)->diffInDays(CarbonImmutable::parse($to)) > 366) {
            throw ValidationException::withMessages(['to' => __('reports.too_long')]);
        }

        $period = new Period($from, $to);
        $builder = app(self::REPORTS[$report]);
        $result = $builder->handle($period);

        if (($data['format'] ?? 'json') === 'csv') {
            $rows = $builder->csv($result, new ReportText(app()->getLocale()));
            $name = sprintf('%s_%s_%s.csv', __("reports.files.{$report}"), $from, $to);

            return response()->streamDownload(function () use ($rows) {
                $out = fopen('php://output', 'w');
                fwrite($out, "\xEF\xBB\xBF");
                foreach ($rows as $row) {
                    fputcsv($out, $row, ';', '"', '');
                }
                fclose($out);
            }, $name, ['Content-Type' => 'text/csv; charset=UTF-8']);
        }

        return response()->json(['data' => $result, 'meta' => ['from' => $from, 'to' => $to]]);
    }
}
