<?php

namespace App\Models;

use App\Enums\MessageChannel;
use App\Enums\MessageEvent;
use App\Enums\MessageStatus;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Table;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\MorphTo;

/** One message as it was sent (or tried): to whom, by which channel, the very text, and what came of it. */
#[Table('message_log')]
#[Fillable(['event', 'channel', 'locale', 'recipient', 'subject', 'body', 'status', 'error', 'about_type', 'about_id', 'sent_by', 'sent_at'])]
class MessageLog extends Model
{
    protected function casts(): array
    {
        return ['event' => MessageEvent::class, 'channel' => MessageChannel::class, 'status' => MessageStatus::class, 'sent_at' => 'datetime'];
    }

    public function about(): MorphTo
    {
        return $this->morphTo();
    }

    public function sender(): BelongsTo
    {
        return $this->belongsTo(User::class, 'sent_by');
    }
}
