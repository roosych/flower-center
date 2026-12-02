<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Actions\Roles\DeleteRoleAction;
use App\Actions\Roles\SaveRoleAction;
use App\Enums\Permission;
use App\Http\Controllers\Concerns\PaginatesLists;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\Admin\Roles\SaveRoleRequest;
use App\Http\Resources\V1\RoleResource;
use App\Models\Role;
use App\Support\TextSearch;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Gate;
use Spatie\QueryBuilder\AllowedFilter;
use Spatie\QueryBuilder\AllowedSort;
use Spatie\QueryBuilder\QueryBuilder;

/** Roles the owner composes from permissions. */
class RoleController extends Controller
{
    use PaginatesLists;

    /** List roles. Filter: `filter[search]`. Sort: `sort=name|-users_count|created_at`. */
    public function index(Request $request): AnonymousResourceCollection
    {
        Gate::authorize(Permission::RolesView->value);

        $roles = QueryBuilder::for(Role::query()->where('guard_name', 'web'), $request)
            ->with('permissions')
            ->withCount('users')
            ->allowedFilters(
                AllowedFilter::callback('search', fn (Builder $q, $value) => $q->where('name', 'ilike', TextSearch::like(TextSearch::typed($value))))->delimiter(''),
            )
            ->allowedSorts('name', 'created_at', AllowedSort::field('users_count'))
            ->defaultSort('name')
            ->paginate($this->perPage($request))
            ->withQueryString();

        return RoleResource::collection($roles);
    }

    public function store(SaveRoleRequest $request, SaveRoleAction $save): RoleResource
    {
        return new RoleResource($save->handle($request->user(), $request->validated()));
    }

    public function show(Role $role): RoleResource
    {
        Gate::authorize(Permission::RolesView->value);

        return new RoleResource($role->load('permissions')->loadCount('users'));
    }

    public function update(SaveRoleRequest $request, Role $role, SaveRoleAction $save): RoleResource
    {
        return new RoleResource($save->handle($request->user(), $request->validated(), $role));
    }

    /** Delete a role that nobody has. */
    public function destroy(Request $request, Role $role, DeleteRoleAction $delete): Response
    {
        Gate::authorize(Permission::RolesDelete->value);
        $delete->handle($request->user(), $role);

        return response()->noContent();
    }
}
