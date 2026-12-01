<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Enums\Permission;
use App\Http\Controllers\Concerns\PaginatesLists;
use App\Http\Controllers\Controller;
use App\Http\Resources\V1\ActivityResource;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\Gate;
use Spatie\Activitylog\Models\Activity;
use Spatie\QueryBuilder\AllowedFilter;
use Spatie\QueryBuilder\QueryBuilder;

/** The activity log: who changed what and when. */
class ActivityController extends Controller
{
    use PaginatesLists;

    /**
     * Filters: `filter[causer_id]`, `filter[subject_type]` (user, role…), `filter[subject_id]`, `filter[event]`
     * (created|updated|deleted|restored), `filter[from]` and `filter[to]` (dates). Newest first.
     */
    public function index(Request $request): AnonymousResourceCollection
    {
        Gate::authorize(Permission::ActivityView->value);

        $activities = QueryBuilder::for(Activity::query()->with(['causer', 'subject' => fn ($morph) => $morph->withoutGlobalScopes()]), $request)
            ->allowedFilters(
                AllowedFilter::exact('causer_id'),
                AllowedFilter::exact('subject_type'),
                AllowedFilter::exact('subject_id'),
                AllowedFilter::exact('event'),
                AllowedFilter::callback('from', fn (Builder $q, $value) => $q->whereDate('created_at', '>=', $value)),
                AllowedFilter::callback('to', fn (Builder $q, $value) => $q->whereDate('created_at', '<=', $value)),
            )
            ->allowedSorts('id', 'created_at')
            ->defaultSort('-id')
            ->paginate($this->perPage($request, 50))
            ->withQueryString();

        return ActivityResource::collection($activities);
    }
}
