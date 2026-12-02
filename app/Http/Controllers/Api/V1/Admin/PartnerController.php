<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Actions\Partners\BuildStatement;
use App\Actions\Partners\ChangePartnerStatus;
use App\Actions\Partners\ReceivePartnerPayment;
use App\Actions\Partners\SavePartner;
use App\Enums\OrderStatus;
use App\Enums\PartnerStatus;
use App\Enums\Permission;
use App\Http\Controllers\Concerns\PaginatesLists;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\Admin\Partners\SavePartnerRequest;
use App\Http\Resources\V1\ActivityResource;
use App\Http\Resources\V1\PartnerResource;
use App\Models\Order;
use App\Models\Partner;
use App\Models\PartnerPayment;
use App\Models\PaymentMethod;
use App\Models\PriceGroup;
use App\Models\User;
use App\Support\TextSearch;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;
use Laravel\Sanctum\PersonalAccessToken;
use Spatie\Activitylog\Models\Activity;
use Spatie\QueryBuilder\AllowedFilter;
use Spatie\QueryBuilder\AllowedSort;
use Spatie\QueryBuilder\QueryBuilder;

/** Wholesale clients: the list and applications, adding one, approving, blocking, the devices they sign in on. */
class PartnerController extends Controller
{
    use PaginatesLists;

    /**
     * Filters: `filter[status]`, `filter[type]`, `filter[manager_id]`, `filter[search]` (name, VÖEN, the owner's name or
     * phone). Sort: `name|created_at` (with `-`). `meta.counts` — how many in each status (pending: applications).
     */
    public function index(Request $request): AnonymousResourceCollection
    {
        Gate::authorize(Permission::PartnersView->value);

        $partners = QueryBuilder::for(Partner::query()->withBalance()->with(['owner', 'manager', 'priceGroup'])->withCount('users'))
            ->allowedFilters(
                AllowedFilter::exact('status'),
                AllowedFilter::exact('price_group_id'),
                // Those owing money (`owed`) or past their day (`overdue`).
                AllowedFilter::callback('debt', fn (Builder $q, $value) => $q->whereRaw(
                    '(select coalesce(sum('.Order::unpaidSql().'), 0) from orders where orders.partner_id = partners.id and orders.status = \'delivered\''
                    .($value === 'overdue' ? ' and orders.due_on < ?' : '').') > 0',
                    $value === 'overdue' ? [now(config('app.shop_timezone'))->toDateString()] : [],
                )),
                AllowedFilter::exact('type'),
                AllowedFilter::exact('manager_id'),
                AllowedFilter::callback('search', function (Builder $q, $value) {
                    $text = TextSearch::typed($value);
                    $digits = preg_replace('/\D/', '', $text);
                    $q->where(fn (Builder $w) => $w
                        ->where('name', 'ilike', TextSearch::like($text))
                        ->orWhereHas('users', fn (Builder $u) => $u->where('name', 'ilike', TextSearch::like($text))
                            ->when($digits !== '', fn ($u) => $u->orWhere('phone', 'like', "%{$digits}%")))
                        ->when($digits !== '', fn ($w) => $w->orWhere('voen', 'like', "%{$digits}%")));
                })->delimiter(''),
            )
            ->allowedSorts('name', 'created_at', AllowedSort::field('owed'))
            ->defaultSort('-created_at')
            ->paginate($this->perPage($request))
            ->withQueryString();

        $counts = Partner::query()->groupBy('status')->selectRaw('status, count(*) as total')->pluck('total', 'status');

        return PartnerResource::collection($partners)->additional(['meta' => [
            'counts' => collect(PartnerStatus::values())->mapWithKeys(fn ($s) => [$s => (int) ($counts[$s] ?? 0)]),
        ]]);
    }

    /** What the partner's form chooses from: managers (active staff), price groups, the ways money is brought. */
    public function options(): JsonResponse
    {
        Gate::authorize(Permission::PartnersView->value);

        return response()->json(['data' => [
            'managers' => User::query()->where('is_active', true)->orderBy('name')->get(['id', 'name']),
            'price_groups' => PriceGroup::query()->orderBy('discount_percent')->get(['id', 'name', 'discount_percent', 'is_default']),
            'payment_methods' => PaymentMethod::query()->ordered()->get()->map(fn (PaymentMethod $m) => ['id' => $m->id, 'name' => $m->getTranslations('name'), 'is_active' => $m->is_active]),
        ]]);
    }

    public function show(Partner $partner): PartnerResource
    {
        Gate::authorize(Permission::PartnersView->value);

        return new PartnerResource(Partner::query()->withBalance()->withStats()->with(['owner', 'manager', 'approver', 'priceGroup'])->withCount('users')->findOrFail($partner->id));
    }

    public function store(SavePartnerRequest $request, SavePartner $save): JsonResponse
    {
        return $this->show($save->handle($request->validated()))->response()->setStatusCode(201);
    }

    public function update(SavePartnerRequest $request, Partner $partner, SavePartner $save): PartnerResource
    {
        return $this->show($save->handle($request->validated(), $partner));
    }

    public function approve(Partner $partner, ChangePartnerStatus $change): PartnerResource
    {
        Gate::authorize(Permission::PartnersManage->value);

        return $this->show($change->approve($partner));
    }

    public function block(Request $request, Partner $partner, ChangePartnerStatus $change): PartnerResource
    {
        Gate::authorize(Permission::PartnersManage->value);
        $data = $request->validate(['reason' => ['required', 'string', 'max:255']]);

        return $this->show($change->block($partner, $data['reason']));
    }

    public function unblock(Partner $partner, ChangePartnerStatus $change): PartnerResource
    {
        Gate::authorize(Permission::PartnersManage->value);

        return $this->show($change->unblock($partner));
    }

    /** Turns an application down: only a pending one; an active partner is blocked instead. */
    public function destroy(Partner $partner, ChangePartnerStatus $change): Response
    {
        Gate::authorize(Permission::PartnersManage->value);
        $change->reject($partner);

        return response()->noContent();
    }

    /**
     * The partner's account: its unpaid orders (oldest first, with what is left and the day to pay by) and the
     * money it brought (`?page=` of 20). The totals come with the partner itself (`balance`).
     */
    public function account(Request $request, Partner $partner): JsonResponse
    {
        Gate::authorize(Permission::PartnersView->value);

        $orders = $partner->orders()
            ->where('status', '!=', OrderStatus::Cancelled->value)
            ->whereRaw(Order::unpaidSql().' > 0')
            ->select('orders.*')->selectRaw(Order::unpaidSql().' as unpaid')
            ->orderByRaw('due_on asc nulls last')->orderBy('delivery_date')->orderBy('id')
            ->get();
        $payments = $partner->payments()->with(['method', 'receiver', 'shares' => fn ($q) => $q->orderBy('id'), 'shares.order:id,number'])->paginate(20);

        return response()->json([
            'data' => [
                'orders' => $orders->map(fn (Order $o) => [
                    'id' => $o->id, 'number' => $o->number, 'status' => $o->status, 'delivery_date' => $o->delivery_date->toDateString(),
                    'total' => $o->total, 'unpaid' => (int) $o->unpaid, 'due_on' => $o->due_on?->toDateString(), 'overdue' => $o->isOverdue(),
                ]),
                'payments' => collect($payments->items())->map(fn (PartnerPayment $p) => [
                    'id' => $p->id, 'amount' => $p->amount, 'paid_on' => $p->paid_on->toDateString(), 'note' => $p->note,
                    'method' => $p->method ? ['id' => $p->method->id, 'name' => $p->method->getTranslations('name')] : null,
                    'received_by' => $p->receiver ? ['id' => $p->receiver->id, 'name' => $p->receiver->name] : null,
                    'orders' => $p->shares->map(fn ($s) => ['id' => $s->order_id, 'number' => $s->order?->number, 'amount' => $s->amount]),
                    'created_at' => $p->created_at,
                ]),
            ],
            'meta' => ['payments' => ['current_page' => $payments->currentPage(), 'last_page' => $payments->lastPage(), 'total' => $payments->total()]],
        ]);
    }

    /**
     * The reconciliation statement for `from`..`to` (shop days; by default this month): the balance at the start,
     * delivered orders and payments with the balance after each, the balance at the end. `locale` az|ru for its words
     * (by default the owner's).
     */
    public function statement(Request $request, Partner $partner, BuildStatement $statement): JsonResponse
    {
        Gate::authorize(Permission::PartnersView->value);
        $today = now(config('app.shop_timezone'));
        $data = $request->validate([
            'from' => ['nullable', 'date_format:Y-m-d'],
            'to' => ['nullable', 'date_format:Y-m-d', 'after_or_equal:from'],
            'locale' => ['nullable', Rule::in(['az', 'ru'])],
        ]);
        $locale = $data['locale'] ?? $partner->owner?->locale?->value ?? 'az';

        return response()->json(['data' => $statement->handle(
            $partner,
            $data['from'] ?? $today->copy()->startOfMonth()->toDateString(),
            $data['to'] ?? $today->toDateString(),
            $locale,
        )]);
    }

    /** Money the partner brought: `amount` (qəpik), `payment_method_id`, `paid_on`, `note`; spread over its unpaid orders. */
    public function receivePayment(Request $request, Partner $partner, ReceivePartnerPayment $receive): PartnerResource
    {
        Gate::authorize(Permission::PartnersPayments->value);
        $data = $request->validate([
            'amount' => ['required', 'integer', 'min:1', 'max:1000000000'],
            'payment_method_id' => ['required', 'integer', Rule::exists('payment_methods', 'id')],
            'paid_on' => ['required', 'date_format:Y-m-d', 'before_or_equal:'.now(config('app.shop_timezone'))->toDateString()],
            'note' => ['nullable', 'string', 'max:255'],
        ], attributes: ['amount' => __('partners.fields.amount')]);
        $receive->handle($partner, $data['amount'], PaymentMethod::findOrFail($data['payment_method_id']), $data['paid_on'], $data['note'] ?? null, $request->user());

        return $this->show($partner);
    }

    /** A payment taken by mistake: its shares go, the orders await the money again. */
    public function destroyPayment(Request $request, Partner $partner, PartnerPayment $payment, ReceivePartnerPayment $receive): PartnerResource
    {
        Gate::authorize(Permission::PartnersPayments->value);
        abort_unless($payment->partner_id === $partner->id, 404);
        $receive->revert($payment, $request->user());

        return $this->show($partner);
    }

    /**
     * What happened to the partner and who did it: the company and its terms, the standing, its people, the money
     * it brought, the devices signed out. Newest first, `?page=` of 30.
     */
    public function history(Request $request, Partner $partner): AnonymousResourceCollection
    {
        Gate::authorize(Permission::PartnersView->value);

        $people = $partner->users()->pluck('id');
        $entries = Activity::query()->with(['causer', 'subject'])
            ->where(fn (Builder $q) => $q->where(fn (Builder $w) => $w->where('subject_type', 'partner')->where('subject_id', $partner->id))
                ->orWhere(fn (Builder $w) => $w->where('subject_type', 'partner_user')->whereIn('subject_id', $people)))
            ->latest('id')
            ->paginate($this->perPage($request, 30));

        return ActivityResource::collection($entries);
    }

    /** The devices the partner's people are signed in on. */
    public function devices(Partner $partner): JsonResponse
    {
        Gate::authorize(Permission::PartnersView->value);

        $tokens = PersonalAccessToken::query()
            ->where('tokenable_type', 'partner_user')
            ->whereIn('tokenable_id', $partner->users()->pluck('id'))
            ->where('expires_at', '>', now())
            ->latest('last_used_at')
            ->get();
        $people = $partner->users()->get()->keyBy('id');

        return response()->json(['data' => $tokens->map(fn (PersonalAccessToken $t) => [
            'id' => $t->id,
            'name' => $t->name,
            'person' => $people[$t->tokenable_id]?->name,
            'last_used_at' => $t->last_used_at,
            'created_at' => $t->created_at,
            'expires_at' => $t->expires_at,
        ])]);
    }

    /** Signs a device out (a lost phone); the history keeps which. */
    public function destroyDevice(Partner $partner, int $token): Response
    {
        Gate::authorize(Permission::PartnersManage->value);
        $device = PersonalAccessToken::query()
            ->where('tokenable_type', 'partner_user')
            ->whereIn('tokenable_id', $partner->users()->pluck('id'))
            ->whereKey($token)
            ->first();
        if ($device) {
            $device->delete();
            activity()->performedOn($partner)->event('updated')->withProperties(['device' => $device->name])->log('device_signed_out');
        }

        return response()->noContent();
    }
}
