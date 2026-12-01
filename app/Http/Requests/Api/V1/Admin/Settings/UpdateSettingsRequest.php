<?php

namespace App\Http\Requests\Api\V1\Admin\Settings;

use App\Enums\Permission;
use App\Rules\AzPhone;
use App\Support\SiteLink;
use App\Support\Translations;
use Illuminate\Foundation\Http\FormRequest;

class UpdateSettingsRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->can(Permission::SettingsManage->value);
    }

    /**
     * What each counter and verification looks like, and how to find it in whatever was pasted: the id alone, or the
     * whole snippet / meta tag the service gave (the owner copies what they see).
     */
    private const TRACKING = [
        'google_analytics' => ['find' => '/\bG-[A-Z0-9]{4,15}\b/i', 'rule' => '/^G-[A-Z0-9]{4,15}$/', 'upper' => true],
        'google_tag_manager' => ['find' => '/\bGTM-[A-Z0-9]{4,12}\b/i', 'rule' => '/^GTM-[A-Z0-9]{4,12}$/', 'upper' => true],
        'yandex_metrika' => ['find' => '/(?:ym\(\s*|watch\/|^)(\d{5,12})\b/', 'rule' => '/^\d{5,12}$/'],
        'meta_pixel' => ['find' => '/(?:[\'"]init[\'"]\s*,\s*[\'"]|[?&]id=|^)(\d{10,20})\b/', 'rule' => '/^\d{10,20}$/'],
        'google_verification' => ['find' => '/content\s*=\s*["\']([^"\']+)["\']/i', 'rule' => '/^[A-Za-z0-9_\-]{10,100}$/'],
        'yandex_verification' => ['find' => '/content\s*=\s*["\']([^"\']+)["\']/i', 'rule' => '/^[A-Za-z0-9_\-]{8,100}$/'],
        'meta_verification' => ['find' => '/content\s*=\s*["\']([^"\']+)["\']/i', 'rule' => '/^[A-Za-z0-9_\-]{8,100}$/'],
        'bing_verification' => ['find' => '/content\s*=\s*["\']([^"\']+)["\']/i', 'rule' => '/^[A-Za-z0-9_\-]{8,100}$/'],
    ];

    /** Colours are kept in one spelling: #E0195F. Counters: the id is taken out of a pasted snippet or meta tag. */
    protected function prepareForValidation(): void
    {
        $marketing = $this->input('marketing');
        if (is_array($marketing) && is_string($marketing['announcement_color'] ?? null)) {
            $this->merge(['marketing' => [...$marketing, 'announcement_color' => strtoupper($marketing['announcement_color'])]]);
        }

        $brand = $this->input('brand');
        if (is_array($brand) && is_string($brand['accent_color'] ?? null)) {
            $this->merge(['brand' => [...$brand, 'accent_color' => strtoupper($brand['accent_color'])]]);
        }

        $tracking = $this->input('tracking');
        if (is_array($tracking)) {
            foreach (self::TRACKING as $field => $shape) {
                if (! is_string($tracking[$field] ?? null)) {
                    continue;
                }
                $value = trim($tracking[$field]);
                if ($value !== '' && preg_match($shape['find'], $value, $found)) {
                    $value = $found[1] ?? $found[0];
                }
                $tracking[$field] = ($shape['upper'] ?? false) ? strtoupper($value) : $value;
            }
            $this->merge(['tracking' => $tracking]);
        }
    }

    public function rules(): array
    {
        return [
            'shop' => ['sometimes', 'array'],
            ...Translations::rules('shop.name', required: true, max: 100, sometimes: true),
            'shop.phone' => ['sometimes', 'nullable', 'string', new AzPhone],
            'shop.whatsapp' => ['sometimes', 'nullable', 'string', new AzPhone],
            'shop.email' => ['sometimes', 'nullable', 'email', 'max:255'],
            'shop.instagram' => ['sometimes', 'nullable', 'string', 'max:100', 'regex:/^[A-Za-z0-9._]+$/'],
            ...Translations::rules('shop.address', max: 255, sometimes: true),
            ...Translations::rules('shop.working_hours', max: 255, sometimes: true),
            'shop.legal_name' => ['sometimes', 'nullable', 'string', 'max:150'],
            'shop.voen' => ['sometimes', 'nullable', 'string', 'digits:10'],
            'shop.bank' => ['sometimes', 'nullable', 'string', 'max:500'],

            'seo' => ['sometimes', 'array'],
            ...Translations::rules('seo.title_template', required: true, max: 70, sometimes: true),
            'seo.title_template.*' => ['nullable', 'string', 'max:70', 'regex:/%s/'],
            ...Translations::rules('seo.home_title', max: 70, sometimes: true),
            ...Translations::rules('seo.home_description', max: 200, sometimes: true),

            'brand' => ['sometimes', 'array'],
            'brand.accent_color' => ['sometimes', 'regex:/^#[0-9A-F]{6}$/'],

            'marketing' => ['sometimes', 'array'],
            'marketing.announcement_enabled' => ['sometimes', 'boolean'],
            ...Translations::rules('marketing.announcement_text', max: 120, sometimes: true),
            // A storefront path or a full web address.
            'marketing.announcement_link' => ['sometimes', 'nullable', 'string', 'max:255', SiteLink::RULE],
            'marketing.announcement_color' => ['sometimes', 'regex:/^#[0-9A-F]{6}$/'],
            ...Translations::rules('marketing.photo_note', max: 300, sometimes: true),

            'tracking' => ['sometimes', 'array'],
            ...collect(self::TRACKING)->mapWithKeys(fn (array $shape, string $field) => [
                "tracking.{$field}" => ['sometimes', 'nullable', 'string', 'max:120', 'regex:'.$shape['rule']],
            ])->all(),
        ];
    }

    public function attributes(): array
    {
        return [
            'shop.name.az' => __('admin.settings.fields.name'),
            'shop.phone' => __('admin.settings.fields.phone'),
            'shop.whatsapp' => 'WhatsApp',
            'shop.instagram' => 'Instagram',
            'shop.legal_name' => __('admin.settings.fields.legal_name'),
            'shop.voen' => 'VÖEN',
            'shop.bank' => __('admin.settings.fields.bank'),
            'seo.title_template.az' => __('admin.settings.fields.title_template'),
            'marketing.announcement_link' => __('admin.settings.fields.announcement_link'),
            ...collect(self::TRACKING)->keys()->mapWithKeys(fn (string $field) => ["tracking.{$field}" => __("admin.settings.fields.{$field}")])->all(),
        ];
    }

    public function messages(): array
    {
        return [
            'seo.title_template.*.regex' => __('admin.settings.title_template_placeholder'),
            'shop.instagram.regex' => __('admin.settings.instagram_format'),
            'marketing.announcement_link.regex' => __('admin.settings.link_format'),
            'tracking.*.regex' => __('admin.settings.tracking_format'),
        ];
    }
}
