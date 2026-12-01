<?php

namespace App\Enums;

/** How a message reaches someone. Each has its own templates: an SMS is short and in Latin letters, WhatsApp may have emoji. */
enum MessageChannel: string
{
    case Sms = 'sms';
    case WhatsApp = 'whatsapp';
    case Mail = 'mail';

    /** @return list<string> */
    public static function values(): array
    {
        return array_column(self::cases(), 'value');
    }

    /** The settings key that switches the channel on (group `messages`). */
    public function setting(): string
    {
        return $this->value.'_enabled';
    }
}
