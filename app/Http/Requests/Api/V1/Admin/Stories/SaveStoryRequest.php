<?php

namespace App\Http\Requests\Api\V1\Admin\Stories;

use App\Enums\Permission;
use App\Support\Translations;
use Illuminate\Foundation\Http\FormRequest;

/** A story: the title on its tile, switched on or off, the days it is shown. */
class SaveStoryRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->can(Permission::StoriesManage->value);
    }

    public function rules(): array
    {
        $partial = $this->route('story') !== null;

        return [
            ...Translations::rules('title', required: true, max: 40, sometimes: $partial),
            'is_active' => ['sometimes', 'boolean'],
            'starts_on' => ['sometimes', 'nullable', 'date_format:Y-m-d'],
            'ends_on' => ['sometimes', 'nullable', 'date_format:Y-m-d', 'after_or_equal:starts_on'],
        ];
    }

    public function attributes(): array
    {
        return ['title.az' => __('admin.stories.title'), 'ends_on' => __('admin.stories.ends_on'), 'starts_on' => __('admin.stories.starts_on')];
    }
}
