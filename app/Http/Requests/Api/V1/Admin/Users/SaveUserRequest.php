<?php

namespace App\Http\Requests\Api\V1\Admin\Users;

use App\Enums\Locale;
use App\Enums\Permission;
use App\Models\User;
use App\Rules\AzPhone;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/** Creating (POST) or changing (PATCH: only the fields sent) a staff member. */
class SaveUserRequest extends FormRequest
{
    protected function prepareForValidation(): void
    {
        if ($this->has('email')) {
            $this->merge(['email' => mb_strtolower(trim((string) $this->input('email')))]);
        }
    }

    /** Access is checked before the fields, so a person without it learns nothing from validation errors. */
    public function authorize(): bool
    {
        $permission = $this->route('user') === null ? Permission::UsersCreate : Permission::UsersUpdate;

        return $this->user()->can($permission->value);
    }

    public function rules(): array
    {
        /** @var User|null $user */
        $user = $this->route('user');
        $creating = $user === null;
        $required = $creating ? 'required' : 'sometimes';

        return [
            'name' => [$required, 'string', 'max:255'],
            // The sign-in and where every link goes: given when adding, never changed (by anyone — not in the profile either).
            // A mistyped address of someone not yet joined: delete them and add again.
            'email' => $creating
                ? ['required', 'string', 'email', 'max:255', Rule::unique('users', 'email')]
                : ['prohibited'],
            'phone' => ['sometimes', 'nullable', 'string', new AzPhone],
            // Their Telegram account's number (the bot tells it): bouquet photos from the staff group are taken from it.
            'telegram_id' => ['sometimes', 'nullable', 'integer', 'min:1', 'max:'.PHP_INT_MAX, Rule::unique('users', 'telegram_id')->ignore($user)],
            // Nobody sets a password for someone else: a new member is invited by email, a forgotten one is reset by link.
            'password' => ['prohibited'],
            'locale' => ['sometimes', Rule::enum(Locale::class)],
            'is_active' => ['sometimes', 'boolean'],
            'is_super_admin' => ['sometimes', 'boolean'],
            'roles' => ['sometimes', 'array'],
            'roles.*' => ['integer', 'distinct', Rule::exists('roles', 'id')->where('guard_name', 'web')],
        ];
    }
}
