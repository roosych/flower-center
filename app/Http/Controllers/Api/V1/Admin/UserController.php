<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Actions\Users\DeleteUserAction;
use App\Actions\Users\SaveUserAction;
use App\Enums\Permission;
use App\Http\Controllers\Concerns\PaginatesLists;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\Admin\Users\SaveUserRequest;
use App\Http\Resources\V1\UserResource;
use App\Models\User;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Gate;
use Spatie\QueryBuilder\AllowedFilter;
use Spatie\QueryBuilder\QueryBuilder;

/** Staff members of the admin panel. */
class UserController extends Controller
{
    use PaginatesLists;

    /**
     * List staff members.
     *
     * Filters: `filter[search]` (name, email, phone), `filter[role]` (role id), `filter[is_active]`, `filter[invited]` (not joined yet),
     * `filter[is_super_admin]`, `filter[trashed]` (with|only). Sort: `sort=name|-created_at|last_login_at|email`.
     */
    public function index(Request $request): AnonymousResourceCollection
    {
        Gate::authorize(Permission::UsersView->value);

        $users = QueryBuilder::for(User::class, $request)
            ->with('roles')
            ->allowedFilters(
                AllowedFilter::scope('search')->delimiter(''),
                AllowedFilter::callback('role', fn (Builder $q, $value) => $q->whereHas('roles', fn (Builder $r) => $r->whereKey($value))),
                AllowedFilter::exact('is_active'),
                AllowedFilter::callback('invited', fn (Builder $q, $value) => filter_var($value, FILTER_VALIDATE_BOOL)
                    ? $q->whereNull('password')
                    : $q->whereNotNull('password')),
                AllowedFilter::exact('is_super_admin'),
                AllowedFilter::trashed(),
            )
            ->allowedSorts('name', 'email', 'created_at', 'last_login_at')
            ->defaultSort('name')
            ->paginate($this->perPage($request))
            ->withQueryString();

        return UserResource::collection($users);
    }

    /** Add a staff member: they get an invitation by email and set their own password. */
    public function store(SaveUserRequest $request, SaveUserAction $save): UserResource
    {
        return new UserResource($save->handle($request->user(), $request->validated()));
    }

    public function show(User $user): UserResource
    {
        Gate::authorize(Permission::UsersView->value);

        return new UserResource($user->load('roles'));
    }

    /** Change a staff member: only the fields sent. Switching off signs them out everywhere; a new email of someone not yet joined gets the invitation. */
    public function update(SaveUserRequest $request, User $user, SaveUserAction $save): UserResource
    {
        return new UserResource($save->handle($request->user(), $request->validated(), $user));
    }

    /** Move to the trash. */
    public function destroy(Request $request, User $user, DeleteUserAction $delete): Response
    {
        Gate::authorize(Permission::UsersDelete->value);
        $delete->handle($request->user(), $user);

        return response()->noContent();
    }

    /** Bring back from the trash. */
    public function restore(Request $request, int $user): UserResource
    {
        Gate::authorize(Permission::UsersDelete->value);
        $model = User::onlyTrashed()->findOrFail($user);
        if (! $request->user()->covers($model)) {
            throw new AuthorizationException(__('admin.users.above_you'));
        }
        $model->restore();

        return new UserResource($model->load('roles'));
    }
}
