<?php

namespace App\Messaging;

use App\Enums\MessageChannel;
use App\Enums\MessageEvent;
use App\Enums\MessageStatus;
use App\Jobs\SendMessage;
use App\Models\MessageLog;
use App\Models\MessageTemplate;
use App\Support\SiteSettings;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Collection;

/**
 * Sends an event's messages so a customer is not flooded: one by phone (WhatsApp, else SMS; an SMS also when the
 * WhatsApp message fails for good) and a letter when there is an e-mail. A channel counts when it is switched on, has a
 * template switched on — in the recipient's language, else in Azerbaijani — and an address. Each is logged, then sent
 * from the queue.
 */
class Messenger
{
    public function __construct(private SiteSettings $settings) {}

    /** Phone channels in the order they are tried: WhatsApp first, an SMS if it is off or the message fails for good. */
    public const BY_PHONE = [MessageChannel::WhatsApp, MessageChannel::Sms];

    /**
     * One message per event by phone (the first channel that can send it) and a letter besides when there is an e-mail.
     *
     * @param  array<string, string|null>  $values  the event's variables; the shop's own are added
     * @return Collection<int, MessageLog> what was queued
     */
    public function send(MessageEvent $event, Recipient $to, array $values, ?Model $about = null): Collection
    {
        $about = $about ? [$about->getMorphClass(), $about->getKey()] : null;

        return collect([
            $this->first(self::BY_PHONE, $event, $to, $values, $about),
            $this->first([MessageChannel::Mail], $event, $to, $values, $about),
        ])->filter()->values();
    }

    /**
     * Queues the message by the first of the channels that can send it (switched on, a template, an address);
     * the rest are handed to the job, to be tried if this one fails for good.
     *
     * @param  list<MessageChannel>  $channels
     * @param  array<string, string|null>  $values
     * @param  array{0: string, 1: int|string}|null  $about  morph type and key
     */
    public function first(array $channels, MessageEvent $event, Recipient $to, array $values, ?array $about = null): ?MessageLog
    {
        while ($channels !== []) {
            $channel = array_shift($channels);
            $template = $this->template($channel, $event, $to);
            if ($template === null) {
                continue;
            }
            $log = $this->queue($template, $this->address($channel, $to), [...$this->shop($template->locale), ...$values], $about);
            $next = $channels === [] ? null : compact('channels', 'event', 'to', 'values', 'about');
            SendMessage::dispatch($log->id, $next)->afterCommit();

            return $log;
        }

        return null;
    }

    private function template(MessageChannel $channel, MessageEvent $event, Recipient $to): ?MessageTemplate
    {
        if (! $this->enabled($channel) || $this->address($channel, $to) === null) {
            return null;
        }
        $mine = MessageTemplate::query()->where('event', $event->value)->where('channel', $channel->value)->where('is_active', true)->get();

        return $mine->firstWhere('locale', $to->locale) ?? $mine->firstWhere('locale', 'az');
    }

    /** A template sent now to one address with sample values, whether the channel is on or not (to see it arrive). */
    public function test(MessageTemplate $template, string $address, ?int $by): MessageLog
    {
        $log = $this->queue($template, $address, [...$template->event->sample($template->locale), ...$this->shop($template->locale)], null, $by);
        SendMessage::dispatchSync($log->id);

        return $log->refresh();
    }

    public function enabled(MessageChannel $channel): bool
    {
        return (bool) ($this->settings->group('messages')[$channel->setting()] ?? false);
    }

    private function address(MessageChannel $channel, Recipient $to): ?string
    {
        return ($channel === MessageChannel::Mail ? $to->email : $to->phone) ?: null;
    }

    /** @return array<string, string|null> */
    private function shop(string $locale): array
    {
        $shop = $this->settings->group('shop');
        $phone = $shop['phone'] ?? null;

        return [
            'shop_name' => $shop['name'][$locale] ?? $shop['name']['az'] ?? null,
            'shop_phone' => $phone ? preg_replace('/^\+994(\d{2})(\d{3})(\d{2})(\d{2})$/', '+994 ($1) $2-$3-$4', $phone) : null,
        ];
    }

    /** @param  array{0: string, 1: int|string}|null  $about */
    private function queue(MessageTemplate $template, string $address, array $values, ?array $about, ?int $by = null): MessageLog
    {
        $log = MessageLog::query()->create([
            'event' => $template->event,
            'channel' => $template->channel,
            'locale' => $template->locale,
            'recipient' => $address,
            'subject' => $template->subject ? Render::text($template->subject, $values) : null,
            'body' => Render::body($template->channel, $template->body, $values),
            'status' => MessageStatus::Queued,
            'about_type' => $about[0] ?? null,
            'about_id' => $about[1] ?? null,
            'sent_by' => $by,
        ]);

        return $log;
    }
}
