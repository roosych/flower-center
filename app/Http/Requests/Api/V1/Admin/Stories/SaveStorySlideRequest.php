<?php

namespace App\Http\Requests\Api\V1\Admin\Stories;

use App\Enums\Permission;
use App\Support\SiteLink;
use App\Support\Translations;
use Illuminate\Foundation\Http\FormRequest;

/**
 * A slide's words and button. The button needs both its text and where it leads: a path on the site
 * ("/ru/catalog/…", the language prefix follows the visitor's) or a full address.
 */
class SaveStorySlideRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->can(Permission::StoriesManage->value);
    }

    public function rules(): array
    {
        return [
            ...Translations::rules('title', max: 60),
            ...Translations::rules('text', max: 300),
            ...Translations::rules('button_text', max: 30),
            'button_url' => ['nullable', 'string', 'max:255', SiteLink::RULE, 'required_with:button_text.az'],
            'button_text.az' => ['nullable', 'string', 'max:30', 'required_with:button_url'],
            'background' => ['sometimes', 'string', 'regex:/^#[0-9A-Fa-f]{6}$/'],
        ];
    }

    public function attributes(): array
    {
        return [
            'title.az' => __('admin.stories.slide_title'),
            'text.az' => __('admin.stories.slide_text'),
            'button_text.az' => __('admin.stories.button_text'),
            'button_url' => __('admin.stories.button_url'),
        ];
    }

    public function messages(): array
    {
        return ['button_url.regex' => __('admin.settings.link_format')];
    }
}
