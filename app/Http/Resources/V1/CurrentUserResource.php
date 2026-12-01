<?php

namespace App\Http\Resources\V1;

use App\Models\User;
use Illuminate\Http\Request;

/**
 * The signed-in person with everything they may do: the panel shows only the menus and buttons in `permissions`.
 *
 * @mixin User
 */
class CurrentUserResource extends UserResource
{
    public function toArray(Request $request): array
    {
        return [
            ...parent::toArray($request),
            'permissions' => $this->permissionNames(),
        ];
    }
}
