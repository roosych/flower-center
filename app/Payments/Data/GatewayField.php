<?php

namespace App\Payments\Data;

/**
 * One setting of a gateway, as the panel shows it. A `secret` is stored encrypted and never sent back:
 * the panel only learns whether it is set, and leaving it empty keeps the stored one.
 */
final readonly class GatewayField
{
    /** @param  array<string, string>  $options  for `select`: value → label */
    public function __construct(
        public string $key,
        public string $label,
        public string $type = 'text',
        public bool $required = false,
        public ?string $hint = null,
        public array $options = [],
    ) {}

    public function isSecret(): bool
    {
        return $this->type === 'secret';
    }

    public function toArray(): array
    {
        return [
            'key' => $this->key,
            'label' => $this->label,
            'type' => $this->type,
            'required' => $this->required,
            'hint' => $this->hint,
            'options' => $this->options === [] ? null : collect($this->options)->map(fn ($label, $value) => ['value' => (string) $value, 'label' => $label])->values()->all(),
        ];
    }
}
