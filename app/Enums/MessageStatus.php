<?php

namespace App\Enums;

/** Where a message stands: waiting in the queue, handed to the provider, or not sent (and why, in `error`). */
enum MessageStatus: string
{
    case Queued = 'queued';
    case Sent = 'sent';
    case Failed = 'failed';
}
