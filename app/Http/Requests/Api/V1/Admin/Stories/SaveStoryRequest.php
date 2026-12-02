<?php

namespace App\Http\Requests\Api\V1\Admin\Stories;

use App\Enums\Permission;
use App\Models\Story;
use App\Support\Translations;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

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

    /**
     * The last day is not before the first — also when only one is changed: the other is the saved one.
     *
     * @return list<\Closure>
     */
    public function after(): array
    {
        return [function (Validator $validator) {
            if ($validator->errors()->hasAny(['starts_on', 'ends_on'])) {
                return;
            }
            /** @var Story|null $story */
            $story = $this->route('story');
            $from = $this->input('starts_on', $story?->starts_on?->toDateString());
            $to = $this->input('ends_on', $story?->ends_on?->toDateString());
            if ($from !== null && $to !== null && $to < $from) {
                $validator->errors()->add('ends_on', __('validation.after_or_equal', ['attribute' => $validator->getDisplayableAttribute('ends_on'), 'date' => $from]));
            }
        }];
    }

    public function attributes(): array
    {
        return ['title.az' => __('admin.stories.title'), 'ends_on' => __('admin.stories.ends_on'), 'starts_on' => __('admin.stories.starts_on')];
    }
}
