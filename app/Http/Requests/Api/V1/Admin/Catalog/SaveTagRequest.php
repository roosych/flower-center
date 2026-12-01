<?php

namespace App\Http\Requests\Api\V1\Admin\Catalog;

use App\Enums\Permission;
use App\Enums\TagType;
use App\Http\Requests\Concerns\ShowcaseRules;
use App\Models\Tag;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class SaveTagRequest extends FormRequest
{
    use ShowcaseRules;

    public function authorize(): bool
    {
        $permission = $this->tag() === null ? Permission::TagsCreate : Permission::TagsUpdate;

        return $this->user()->can($permission->value);
    }

    public function rules(): array
    {
        return [
            // The kind is chosen once: it decides the page's address.
            'type' => [$this->tag() ? 'prohibited' : 'required', Rule::enum(TagType::class)],
            ...$this->showcaseRules('tags', $this->tag()),
        ];
    }

    private function tag(): ?Tag
    {
        return $this->route('tag');
    }
}
