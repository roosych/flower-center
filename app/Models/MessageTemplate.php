<?php

namespace App\Models;

use App\Enums\MessageChannel;
use App\Enums\MessageEvent;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Spatie\Activitylog\Models\Concerns\LogsActivity;
use Spatie\Activitylog\Support\LogOptions;

/** The text of one event for one channel in one language; {variables} are filled in when sent. */
#[Fillable(['event', 'channel', 'locale', 'subject', 'body', 'is_active'])]
class MessageTemplate extends Model
{
    use LogsActivity;

    protected function casts(): array
    {
        return ['event' => MessageEvent::class, 'channel' => MessageChannel::class, 'is_active' => 'boolean'];
    }

    public function getActivitylogOptions(): LogOptions
    {
        return LogOptions::defaults()->logOnly(['subject', 'body', 'is_active'])->logOnlyDirty()->dontLogEmptyChanges();
    }
}
