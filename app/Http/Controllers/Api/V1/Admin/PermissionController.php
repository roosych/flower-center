<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Enums\Permission;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Gate;

/**
 * Every permission, grouped by section, with labels in the request's language: the checkboxes of the role form,
 * and the names the activity log shows for a role's changed permissions.
 */
class PermissionController extends Controller
{
    public function index(): JsonResponse
    {
        Gate::any([Permission::RolesView->value, Permission::ActivityView->value]) || abort(403);

        $groups = collect(Permission::cases())
            ->groupBy(fn (Permission $permission) => $permission->group())
            ->map(fn ($permissions, string $group) => [
                'group' => $group,
                'label' => __('permissions.groups.'.$group),
                'permissions' => $permissions->map(fn (Permission $p) => ['name' => $p->value, 'label' => $p->label()])->values(),
            ])
            ->values();

        return response()->json(['data' => $groups]);
    }
}
