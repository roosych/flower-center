<?php

namespace App\Http\Requests\Api\V1\Admin\Auth;

use App\Enums\Locale;
use App\Rules\AzPhone;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateProfileRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            'name' => ['sometimes', 'required', 'string', 'max:255'],
            'phone' => ['sometimes', 'nullable', 'string', new AzPhone],
            'locale' => ['sometimes', 'required', Rule::enum(Locale::class)],
        ];
    }
}
