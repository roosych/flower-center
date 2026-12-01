<?php

namespace App\Jobs;

use App\Enums\MessageChannel;
use App\Enums\MessageStatus;
use App\Messaging\Contracts\WhatsAppSender;
use App\Messaging\Messenger;
use App\Models\MessageLog;
use App\Sms\Contracts\SmsSender;
use App\Support\SiteSettings;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Mail\Message;
use Illuminate\Support\Facades\Mail;
use Throwable;

/**
 * Hands one logged message to its channel's provider and notes what came of it. A failure is retried by the queue;
 * the last one stays in the log with its error, and the message goes by the next channel if there is one.
 */
class SendMessage implements ShouldQueue
{
    use Queueable;

    /** @param  array<string, mixed>|null  $fallback  arguments for {@see Messenger::first()}: the channels left to try */
    public function __construct(public int $logId, public ?array $fallback = null) {}

    public function handle(SmsSender $sms, WhatsAppSender $whatsapp, SiteSettings $settings): void
    {
        $log = MessageLog::query()->find($this->logId);
        if ($log === null || $log->status === MessageStatus::Sent) {
            return;
        }

        try {
            match ($log->channel) {
                MessageChannel::Sms => $sms->send($log->recipient, $log->body),
                MessageChannel::WhatsApp => $whatsapp->send($log->recipient, $log->body),
                MessageChannel::Mail => Mail::send('mail.message', [
                    'body' => $log->body,
                    'shop' => $settings->group('shop')['name'][$log->locale] ?? $settings->group('shop')['name']['az'] ?? config('app.name'),
                ], fn (Message $mail) => $mail->to($log->recipient)->subject($log->subject ?? '')),
            };
        } catch (Throwable $e) {
            $log->update(['status' => MessageStatus::Failed, 'error' => mb_substr($e->getMessage(), 0, 1000)]);
            throw $e;
        }

        $log->update(['status' => MessageStatus::Sent, 'error' => null, 'sent_at' => now()]);
    }

    /** Out of retries (a number not on WhatsApp, say): the next channel gets its turn. */
    public function failed(Throwable $e): void
    {
        if ($this->fallback !== null) {
            app(Messenger::class)->first(...$this->fallback);
        }
    }
}
