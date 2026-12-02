<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Actions\Stock\PostStockDocument;
use App\Actions\Stock\SaveStockItem;
use App\Enums\Permission;
use App\Enums\StockKind;
use App\Http\Controllers\Concerns\PaginatesLists;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\Admin\Stock\PostStockDocumentRequest;
use App\Http\Requests\Api\V1\Admin\Stock\SaveStockItemRequest;
use App\Http\Resources\V1\StockDocumentResource;
use App\Http\Resources\V1\StockItemResource;
use App\Models\StockDocument;
use App\Models\StockItem;
use App\Models\StockMovement;
use App\Support\Stock\StockLedger;
use App\Support\TextSearch;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Gate;
use Spatie\QueryBuilder\AllowedFilter;
use Spatie\QueryBuilder\AllowedSort;
use Spatie\QueryBuilder\QueryBuilder;

/** The stock: items and their quantities, the movements of one, and the documents that move them. */
class StockController extends Controller
{
    use PaginatesLists;

    /**
     * Filters: `filter[search]` (name or code), `filter[kind]`, `filter[status]` (active|hidden|any; active by default),
     * `filter[low]=1` (at or below the warning level). Sort: `name|on_hand|available` (with `-`).
     */
    public function items(Request $request): AnonymousResourceCollection
    {
        Gate::authorize(Permission::StockView->value);

        $items = QueryBuilder::for($this->withQuantities(StockItem::query()))
            ->allowedFilters(
                AllowedFilter::callback('search', fn (Builder $q, $value) => $q->where(fn (Builder $w) => $w
                    ->where('name', 'ilike', TextSearch::like(TextSearch::typed($value)))->orWhere('sku', 'ilike', TextSearch::like(TextSearch::typed($value)))))->delimiter(''),
                AllowedFilter::exact('kind'),
                AllowedFilter::callback('status', fn (Builder $q, $value) => match ($value) {
                    'hidden' => $q->where('is_active', false),
                    'any', 'all' => $q,
                    default => $q->where('is_active', true),
                })->default('active'),
                AllowedFilter::callback('low', fn (Builder $q, $value) => filter_var($value, FILTER_VALIDATE_BOOL)
                    ? $q->whereNotNull('min_quantity')->whereRaw(StockLedger::onHandSql().' - '.StockLedger::reservedSql().' <= min_quantity')
                    : $q),
            )
            ->allowedSorts(
                'name',
                AllowedSort::callback('on_hand', fn (Builder $q, bool $desc) => $q->orderBy('on_hand', $desc ? 'desc' : 'asc')),
                AllowedSort::callback('available', fn (Builder $q, bool $desc) => $q->orderBy('available', $desc ? 'desc' : 'asc')),
            )
            ->defaultSort('name')
            ->paginate($this->perPage($request, 50))
            ->withQueryString();

        return StockItemResource::collection($items)->additional(['meta' => ['low' => $this->lowCount()]]);
    }

    public function showItem(StockItem $item): StockItemResource
    {
        Gate::authorize(Permission::StockView->value);

        return new StockItemResource($this->withQuantities(StockItem::query())->findOrFail($item->id));
    }

    public function storeItem(SaveStockItemRequest $request, SaveStockItem $save): JsonResponse
    {
        $item = $save->handle($request->validated());

        return (new StockItemResource($this->withQuantities(StockItem::query())->findOrFail($item->id)))->response()->setStatusCode(201);
    }

    public function updateItem(SaveStockItemRequest $request, StockItem $item, SaveStockItem $save): StockItemResource
    {
        $save->handle($request->validated(), $item);

        return new StockItemResource($this->withQuantities(StockItem::query())->findOrFail($item->id));
    }

    /** Only an item that never moved and nothing uses; otherwise hide it. */
    public function destroyItem(StockItem $item, SaveStockItem $save): Response
    {
        Gate::authorize(Permission::StockManage->value);
        $save->delete($item);

        return response()->noContent();
    }

    /** What came in and went out of one item, newest first, with the quantity after each. */
    public function movements(Request $request, StockItem $item): JsonResponse
    {
        Gate::authorize(Permission::StockView->value);

        $page = StockMovement::query()
            ->fromSub(StockMovement::query()->where('stock_item_id', $item->id)
                ->select('stock_movements.*')->selectRaw('sum(quantity) over (order by created_at, id) as balance'), 'stock_movements')
            ->with(['document:id,type,reason,source,supplier', 'order:id,number', 'user:id,name'])
            ->orderByDesc('created_at')->orderByDesc('id')
            ->paginate($this->perPage($request, 50));

        return response()->json([
            'data' => collect($page->items())->map(fn (StockMovement $m) => [
                'id' => $m->id,
                'quantity' => $m->quantity,
                'balance' => (int) $m->getAttribute('balance'),
                'reason' => $m->reason,
                'document' => $m->document ? ['id' => $m->document->id, 'type' => $m->document->type, 'reason' => $m->document->reason, 'supplier' => $m->document->supplier] : null,
                'order' => $m->order ? ['id' => $m->order->id, 'number' => $m->order->number] : null,
                'user' => $m->user ? ['id' => $m->user->id, 'name' => $m->user->name] : null,
                'created_at' => $m->created_at,
            ]),
            'meta' => ['current_page' => $page->currentPage(), 'last_page' => $page->lastPage(), 'per_page' => $page->perPage(), 'total' => $page->total()],
        ]);
    }

    /**
     * Every item that is not hidden, small, for pickers: a document's lines, a product's composition, the order form.
     * Read by whoever edits any of them.
     */
    public function options(Request $request): JsonResponse
    {
        abort_unless($request->user()->canAny([Permission::StockView->value, Permission::ProductsView->value, Permission::OrdersView->value]), 403);

        $items = $this->withQuantities(StockItem::query())
            ->where(fn (Builder $q) => $q->where('is_active', true)->orWhereIn('id', (array) $request->query('ids', [])))
            ->orderBy('name')->get();

        return response()->json(['data' => $items->map(fn (StockItem $item) => [
            'id' => $item->id,
            'name' => $item->name,
            'kind' => $item->kind,
            'unit' => $item->unit,
            'cost' => $item->cost,
            'on_hand' => (int) $item->getAttribute('on_hand'),
            'available' => (int) $item->getAttribute('available'),
            'is_active' => $item->is_active,
        ])]);
    }

    /** Filters: `filter[type]`, `filter[from]`/`[to]` (the document's date), `filter[item]` (has a line of it). Newest first. */
    public function documents(Request $request): AnonymousResourceCollection
    {
        Gate::authorize(Permission::StockView->value);

        $documents = QueryBuilder::for(StockDocument::query()->with('user:id,name')->withCount('lines')->withSum('lines', 'quantity'))
            ->allowedFilters(
                AllowedFilter::exact('type'),
                AllowedFilter::callback('from', fn (Builder $q, $value) => $q->whereDate('date', '>=', $value)),
                AllowedFilter::callback('to', fn (Builder $q, $value) => $q->whereDate('date', '<=', $value)),
                AllowedFilter::callback('item', fn (Builder $q, $value) => $q->whereHas('lines', fn (Builder $l) => $l->where('stock_item_id', (int) $value))),
            )
            ->allowedSorts('date', 'id')
            ->defaultSort('-date', '-id')
            ->paginate($this->perPage($request))
            ->withQueryString();

        return StockDocumentResource::collection($documents);
    }

    public function showDocument(StockDocument $document): StockDocumentResource
    {
        Gate::authorize(Permission::StockView->value);

        return new StockDocumentResource($document->load(['lines.item', 'user']));
    }

    public function storeDocument(PostStockDocumentRequest $request, PostStockDocument $post): JsonResponse
    {
        return (new StockDocumentResource($post->handle($request->validated())))->response()->setStatusCode(201);
    }

    /** Undoes a document: its quantities go back as they were. */
    public function destroyDocument(StockDocument $document, PostStockDocument $post): Response
    {
        Gate::authorize(Permission::StockManage->value);
        $post->delete($document);

        return response()->noContent();
    }

    /** Kinds in the order the panel shows them, with how many items each has. */
    public function summary(): JsonResponse
    {
        Gate::authorize(Permission::StockView->value);

        $counts = StockItem::query()->where('is_active', true)->groupBy('kind')->selectRaw('kind, count(*) as total')->pluck('total', 'kind');

        return response()->json(['data' => [
            'kinds' => collect(StockKind::cases())->map(fn (StockKind $kind) => ['kind' => $kind, 'count' => (int) ($counts[$kind->value] ?? 0)]),
            'low' => $this->lowCount(),
        ]]);
    }

    private function withQuantities(Builder $query): Builder
    {
        return $query->select('stock_items.*')
            ->selectRaw(StockLedger::onHandSql().' as on_hand')
            ->selectRaw(StockLedger::reservedSql().' as reserved')
            ->selectRaw('('.StockLedger::onHandSql().' - '.StockLedger::reservedSql().') as available');
    }

    private function lowCount(): int
    {
        return StockItem::query()->where('is_active', true)->whereNotNull('min_quantity')
            ->whereRaw(StockLedger::onHandSql().' - '.StockLedger::reservedSql().' <= min_quantity')->count();
    }
}
