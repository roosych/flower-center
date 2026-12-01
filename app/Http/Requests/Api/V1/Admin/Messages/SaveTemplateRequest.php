<?php

namespace App\Http\Requests\Api\V1\Admin\Messages;

use App\Enums\MessageChannel;
use App\Enums\MessageEvent;
use App\Enums\Permission;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

/**
 * A template's text for one event, channel and language: a letter needs a subject, an SMS and a WhatsApp message have
 * none; only the event's {variables} may be used.
 */
class SaveTemplateRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->can(Permission::MessagesManage->value);
    }

    public function rules(): array
    {
        $mail = $this->route('channel') === MessageChannel::Mail->value;

        return [
            'subject' => [$mail ? 'required' : 'prohibited', 'string', 'max:200'],
            'body' => ['required', 'string', 'max:'.($this->route('channel') === MessageChannel::Sms->value ? 1000 : 5000)],
            'is_active' => ['sometimes', 'boolean'],
        ];
    }

    public function after(): array
    {
        return [function (Validator $validator) {
            $event = MessageEvent::from($this->route('event'));
            foreach (['subject', 'body'] as $field) {
                preg_match_all('/\{([a-z_]+)\}/', (string) $this->input($field), $m);
                $unknown = array_diff(array_unique($m[1]), $event->variables());
                if ($unknown !== []) {
                    $validator->errors()->add($field, __('admin.messages.unknown_variables', ['list' => '{'.implode('}, {', $unknown).'}']));
                }
            }
        }];
    }
}
