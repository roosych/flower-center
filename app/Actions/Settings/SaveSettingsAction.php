<?php

namespace App\Actions\Settings;

use App\Support\SiteSettings;
use App\Support\Translations;

/** Saves the groups that were sent, dropping empty translations, and writes what changed to the activity log. */
class SaveSettingsAction
{
    private const TRANSLATED = ['name', 'address', 'working_hours', 'title_template', 'home_title', 'home_description', 'announcement_text'];

    public function __construct(private SiteSettings $settings) {}

    /** @param array<string, array<string, mixed>> $data */
    public function handle(array $data): array
    {
        foreach (array_intersect_key($data, SiteSettings::DEFAULTS) as $group => $values) {
            $before = $this->settings->group($group);
            $values = collect($values)
                ->map(fn ($value, $field) => match (true) {
                    in_array($field, self::TRANSLATED, true) => Translations::clean($value) ?: null,
                    default => $value,
                })
                ->all();

            $this->settings->put($group, $values);

            $changed = collect($values)->filter(fn ($value, $field) => ($before[$field] ?? null) !== $value);
            if ($changed->isNotEmpty()) {
                activity()->performedOn($this->settings->seoRecord())->event('updated')
                    ->withChanges([
                        'attributes' => $changed->mapWithKeys(fn ($value, $field) => ["{$group}.{$field}" => $value])->all(),
                        'old' => $changed->mapWithKeys(fn ($value, $field) => ["{$group}.{$field}" => $before[$field] ?? null])->all(),
                    ])
                    ->log('settings');
            }
        }

        return $this->settings->all();
    }
}
