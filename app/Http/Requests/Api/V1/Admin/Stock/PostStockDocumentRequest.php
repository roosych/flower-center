<?php

namespace App\Http\Requests\Api\V1\Admin\Stock;

use App\Enums\Permission;
use App\Enums\StockDocumentType;
use App\Enums\StockSource;
use App\Enums\WriteOffReason;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/** A receipt, write-off or count: its date, where from or why, and the lines (cost of one in qəpik, receipt only). */
class PostStockDocumentRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->can(Permission::StockManage->value);
    }

    public function rules(): array
    {
        $type = StockDocumentType::tryFrom((string) $this->input('type'));

        return [
            'type' => ['required', Rule::enum(StockDocumentType::class)],
            'date' => ['required', 'date_format:Y-m-d', 'before_or_equal:'.now(config('app.shop_timezone'))->addDay()->toDateString()],
            'source' => [$type === StockDocumentType::Receipt ? 'required' : 'prohibited', Rule::enum(StockSource::class)],
            'supplier' => [$type === StockDocumentType::Receipt ? 'nullable' : 'prohibited', 'string', 'max:120'],
            'reason' => [$type === StockDocumentType::WriteOff ? 'required' : 'prohibited', Rule::enum(WriteOffReason::class)],
            'note' => ['nullable', 'string', 'max:2000'],
            'lines' => ['required', 'array', 'min:1', 'max:300'],
            'lines.*.stock_item_id' => ['required', 'integer', Rule::exists('stock_items', 'id')],
            // A count may find none; a receipt or write-off of nothing means nothing.
            'lines.*.quantity' => ['required', 'integer', $type === StockDocumentType::Count ? 'min:0' : 'min:1', 'max:1000000'],
            'lines.*.cost' => [$type === StockDocumentType::Receipt ? 'nullable' : 'prohibited', 'integer', 'min:0', 'max:10000000'],
        ];
    }

    public function attributes(): array
    {
        return [
            'lines' => __('admin.stock.fields.lines'),
            'lines.*.quantity' => __('admin.stock.fields.quantity'),
            'lines.*.stock_item_id' => __('admin.stock.fields.item'),
            'source' => __('admin.stock.fields.source'),
            'reason' => __('admin.stock.fields.reason'),
        ];
    }
}
