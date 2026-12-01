<?php

namespace App\Http\Requests\Api\V1\Admin\Roles;

use App\Enums\Permission;
use App\Models\Role;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class SaveRoleRequest extends FormRequest
{
    /** Access is checked before the fields, so a person without it learns nothing from validation errors. */
    public function authorize(): bool
    {
        $permission = $this->route('role') === null ? Permission::RolesCreate : Permission::RolesUpdate;

        return $this->user()->can($permission->value);
    }

    public function rules(): array
    {
        /** @var Role|null $role */
        $role = $this->route('role');
        $required = $role === null ? 'required' : 'sometimes';

        return [
            'name' => [$required, 'string', 'max:100', Rule::unique('roles', 'name')->where('guard_name', 'web')->ignore($role)],
            'description' => ['sometimes', 'nullable', 'string', 'max:255'],
            'permissions' => [$required, 'array'],
            'permissions.*' => ['string', 'distinct', Rule::enum(Permission::class)],
        ];
    }
}
