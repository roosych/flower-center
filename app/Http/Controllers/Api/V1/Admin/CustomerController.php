<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Enums\Permission;
use App\Http\Controllers\Concerns\PaginatesLists;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\Admin\Customers\SaveCustomerRequest;
use App\Http\Resources\V1\ActivityResource;
use App\Http\Resources\V1\CustomerResource;
use App\Models\Customer;
use App\Support\TextSearch;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\ValidationException;
use Spatie\Activitylog\Models\Activity;
use Spatie\QueryBuilder\AllowedFilter;
use Spatie\QueryBuilder\AllowedSort;
use Spatie\QueryBuilder\QueryBuilder;

/**
 * Retail customers: found again by phone when they order; staff see their orders and money, keep a note, a warning
 * and the language messages to them go in. Partners are not here (see PartnerController).
 */
class CustomerController extends Controller
{
    use PaginatesLists;

    /**
     * Filters: `filter[search]` (name, phone digits, email), `filter[alert]=1` (with a warning), `filter[orders]=none|repeat`
     * (never ordered / more than once). Sort: `name|created_at|orders_count|spent|last_order_on` (with `-`).
     */
    public function index(Request $request): AnonymousResourceCollection
    {
        Gate::authorize(Permission::CustomersView->value);

        $customers = QueryBuilder::for(Customer::query()->withStats())
            ->allowedFilters(
                AllowedFilter::callback('search', function (Builder $q, $value) {
                    $text = TextSearch::typed($value);
                    $digits = preg_replace('/\D/', '', $text);
                    $q->where(fn (Builder $w) => $w->where('name', 'ilike', TextSearch::like($text))->orWhere('email', 'ilike', TextSearch::like($text))
                        ->when(strlen($digits) >= 3, fn (Builder $w) => $w->orWhere('phone', 'like', "%{$digits}%")));
                })->delimiter(''),
                AllowedFilter::callback('alert', fn (Builder $q, $value) => filter_var($value, FILTER_VALIDATE_BOOL) ? $q->whereNotNull('alert') : $q->whereNull('alert')),
                AllowedFilter::callback('orders', fn (Builder $q, $value) => $q->whereRaw(
                    "(select count(*) from orders where orders.customer_id = customers.id and orders.status <> 'cancelled') ".($value === 'repeat' ? '> 1' : '= 0'),
                )),
            )
            ->allowedSorts('name', 'created_at', AllowedSort::field('orders_count'), AllowedSort::field('spent'), AllowedSort::field('last_order_on'))
            ->defaultSort('-created_at')
            ->paginate($this->perPage($request))
            ->withQueryString();

        return CustomerResource::collection($customers);
    }

    /** A customer with their numbers and the addresses they had flowers taken to (most used first). */
    public function show(Customer $customer): JsonResponse
    {
        Gate::authorize(Permission::CustomersView->value);

        $addresses = DB::table('orders')->where('customer_id', $customer->id)->whereNotNull('address')->where('address', '<>', '')
            ->groupBy('address')->selectRaw('address, count(*) as times, max(delivery_date) as last_on')
            ->orderByDesc('times')->orderByDesc('last_on')->limit(10)->get()
            ->map(fn ($row) => ['address' => $row->address, 'times' => (int) $row->times, 'last_on' => $row->last_on]);

        return (new CustomerResource(Customer::query()->withStats()->findOrFail($customer->id)))
            ->additional(['meta' => ['addresses' => $addresses]])->response();
    }

    public function store(SaveCustomerRequest $request): JsonResponse
    {
        $customer = Customer::query()->create($this->clean($request->validated()));

        return $this->show($customer)->setStatusCode(201);
    }

    public function update(SaveCustomerRequest $request, Customer $customer): JsonResponse
    {
        $customer->fill($this->clean($request->validated()))->save();

        return $this->show($customer);
    }

    /** Only one who never ordered (a mistake); the orders keep their customer otherwise. */
    public function destroy(Customer $customer): Response
    {
        Gate::authorize(Permission::CustomersManage->value);
        if ($customer->orders()->exists()) {
            throw ValidationException::withMessages(['customer' => __('admin.customers.has_orders')]);
        }
        $customer->delete();

        return response()->noContent();
    }

    /** What was changed in the customer's card, and by whom. */
    public function history(Request $request, Customer $customer): AnonymousResourceCollection
    {
        Gate::authorize(Permission::CustomersView->value);

        return ActivityResource::collection(Activity::query()->with(['causer', 'subject'])
            ->where('subject_type', 'customer')->where('subject_id', $customer->id)
            ->latest('id')->paginate($this->perPage($request, 30)));
    }

    /** Empty texts are kept as none. */
    private function clean(array $data): array
    {
        foreach (['email', 'note', 'alert'] as $field) {
            if (array_key_exists($field, $data)) {
                $data[$field] = trim((string) $data[$field]) ?: null;
            }
        }

        return $data;
    }
}
