<?php

namespace App\Actions\Catalog;

use App\Models\Attribute;
use App\Models\AttributeValue;
use App\Support\Slugger;
use App\Support\Translations;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Creates or changes an attribute with its whole list of values, sent in their order: values left out
 * are removed, new ones (without id) added. Empty codes are made from the Azerbaijani name.
 */
class SaveAttributeAction
{
    public function handle(array $data, ?Attribute $attribute = null): Attribute
    {
        return DB::transaction(function () use ($data, $attribute) {
            $attribute ??= new Attribute;
            $attribute->fill(collect($data)->only(['type', 'is_filterable', 'is_visible'])->all());
            foreach (['name', 'unit'] as $field) {
                if (array_key_exists($field, $data)) {
                    $attribute->setTranslations($field, Translations::clean($data[$field]));
                }
            }
            if (array_key_exists('code', $data) || ! $attribute->exists) {
                $attribute->code = ($data['code'] ?? null) ?: $this->uniqueCode($attribute);
            }
            // A unit belongs to numbers only.
            if ($attribute->type->hasValues()) {
                $attribute->unit = null;
            }
            $attribute->save();

            if (array_key_exists('values', $data)) {
                $this->syncValues($attribute, $data['values']);
            }

            return $attribute->load('values');
        });
    }

    private function syncValues(Attribute $attribute, array $values): void
    {
        $before = $attribute->values()->get()->map(fn (AttributeValue $v) => $v->getTranslation('name', 'az'))->all();
        $keep = collect($values)->pluck('id')->filter()->all();
        $attribute->values()->whereNotIn('id', $keep)->delete();

        $taken = $attribute->values()->pluck('code')->all();
        foreach (array_values($values) as $index => $value) {
            $model = isset($value['id']) ? $attribute->values()->findOrFail($value['id']) : new AttributeValue;
            $model->attribute_id = $attribute->id;
            $model->setTranslations('name', Translations::clean($value['name']));
            $model->position = $index + 1;

            $code = ($value['code'] ?? null) ?: ($model->code ?: Slugger::make($model->getTranslation('name', 'az'), 'az'));
            $base = $code ?: 'value';
            for ($i = 2; in_array($code, array_diff($taken, [$model->code]), true) || $code === ''; $i++) {
                $code = "{$base}-{$i}";
            }
            $model->code = $code;
            $model->save();
            $taken[] = $code;
        }

        $after = $attribute->values()->get()->map(fn (AttributeValue $v) => $v->getTranslation('name', 'az'))->all();
        if ($before !== $after && ! $attribute->wasRecentlyCreated) {
            activity()->performedOn($attribute)->event('updated')
                ->withChanges(['attributes' => ['values' => $after], 'old' => ['values' => $before]])
                ->log('updated');
        }
    }

    /** "Çiçək növü" → cicek_novu, "cicek_novu_2" when taken. */
    private function uniqueCode(Attribute $attribute): string
    {
        $base = Str::slug(Slugger::source($attribute->getTranslation('name', 'az'), 'az'), '_') ?: 'attribute';
        $base = preg_match('/^[a-z]/', $base) ? $base : "a_{$base}";
        $code = Str::limit($base, 36, '');
        for ($i = 2; Attribute::query()->where('code', $code)->whereKeyNot($attribute->id)->exists(); $i++) {
            $code = Str::limit($base, 36, '')."_{$i}";
        }

        return $code;
    }
}
