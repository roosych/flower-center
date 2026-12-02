<?php

namespace App\Http\Requests\Api\V1\Admin\Users;

use App\Enums\Permission;
use App\Models\User;
use Illuminate\Foundation\Http\FormRequest;

/**
 * Sending a staff member their invitation, its link or a password reset link: whoever may change them
 * (users.update and every permission they have; someone with full access only by someone with full access).
 */
class ManageUserAccessRequest extends FormRequest
{
    public function authorize(): bool
    {
        /** @var User $target */
        $target = $this->route('user');
        $actor = $this->user();

        return $actor->can(Permission::UsersUpdate->value) && ($target->is($actor) || $actor->covers($target));
    }

    public function rules(): array
    {
        return [];
    }
}
