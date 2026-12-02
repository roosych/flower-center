<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Enums\MessageChannel;
use App\Enums\MessageEvent;
use App\Enums\MessageStatus;
use App\Enums\Permission;
use App\Http\Controllers\Concerns\PaginatesLists;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\Admin\Messages\SaveTemplateRequest;
use App\Messaging\Messenger;
use App\Messaging\OrderMessages;
use App\Messaging\Render;
use App\Messaging\SmsText;
use App\Models\MessageLog;
use App\Models\MessageTemplate;
use App\Models\Order;
use App\Rules\AzPhone;
use App\Support\SiteSettings;
use App\Support\TextSearch;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;
use Spatie\QueryBuilder\AllowedFilter;
use Spatie\QueryBuilder\QueryBuilder;
use Throwable;

/**
 * Messages to customers: the channels (switched on or off; the provider is set in .env), a template for each event ×
 * channel × language, a preview and a test send, and the log of what was sent.
 */
class MessageController extends Controller
{
    use PaginatesLists;

    /** Every event with its variables, the channels, and all templates. */
    public function index(Messenger $messenger, OrderMessages $orders): JsonResponse
    {
        Gate::authorize(Permission::MessagesView->value);

        return response()->json(['data' => [
            'events' => collect(MessageEvent::cases())->map(fn (MessageEvent $e) => ['code' => $e->value, 'enabled' => $orders->enabled($e), 'variables' => $e->variables()]),
            'channels' => collect(MessageChannel::cases())->map(fn (MessageChannel $c) => [
                'code' => $c->value,
                'enabled' => $messenger->enabled($c),
                'driver' => match ($c) {
                    MessageChannel::Sms => config('sms.driver'),
                    MessageChannel::WhatsApp => config('whatsapp.driver'),
                    MessageChannel::Mail => config('mail.default'),
                },
            ]),
            'templates' => MessageTemplate::query()->orderBy('id')->get()->map(fn (MessageTemplate $t) => $this->template($t)),
        ]]);
    }

    /** Writes (or first creates) the template of an event, channel and language. */
    public function save(SaveTemplateRequest $request, string $event, string $channel, string $locale): JsonResponse
    {
        $template = MessageTemplate::query()->firstOrNew(['event' => $event, 'channel' => $channel, 'locale' => $locale]);
        $template->fill(['subject' => $request->validated('subject'), 'body' => $request->validated('body'), 'is_active' => $request->validated('is_active', $template->is_active ?? true)])->save();

        return response()->json(['data' => $this->template($template)]);
    }

    /** A text as it would go out with sample values: an SMS in Latin letters, with its length and parts. */
    public function preview(Request $request): JsonResponse
    {
        Gate::authorize(Permission::MessagesView->value);
        $data = $request->validate([
            'event' => ['required', Rule::enum(MessageEvent::class)],
            'channel' => ['required', Rule::enum(MessageChannel::class)],
            'locale' => ['required', Rule::in(['az', 'ru'])],
            'subject' => ['nullable', 'string', 'max:200'],
            'body' => ['nullable', 'string', 'max:5000'],
        ]);
        $event = MessageEvent::from($data['event']);
        $channel = MessageChannel::from($data['channel']);
        $values = [...$event->sample($data['locale']), 'shop_name' => app(SiteSettings::class)->shopName(), 'shop_phone' => '+994 (50) 123-45-67'];
        $body = Render::body($channel, (string) ($data['body'] ?? ''), $values);

        return response()->json(['data' => [
            'subject' => ! empty($data['subject']) ? Render::text($data['subject'], $values) : null,
            'body' => $body,
            'sms' => $channel === MessageChannel::Sms ? SmsText::measure($body) : null,
        ]]);
    }

    /** Sends the saved template now, with sample values, to a phone or an address: to see it arrive. */
    public function test(Request $request, Messenger $messenger, string $event, string $channel, string $locale): JsonResponse
    {
        Gate::authorize(Permission::MessagesManage->value);
        $data = $request->validate(['to' => ['required', 'string', $channel === MessageChannel::Mail->value ? 'email' : new AzPhone]]);
        $template = MessageTemplate::query()->where(['event' => $event, 'channel' => $channel, 'locale' => $locale])->firstOrFail();

        try {
            $log = $messenger->test($template, $data['to'], $request->user()->id);
        } catch (Throwable) {
            $log = MessageLog::query()->latest('id')->first();
        }

        return response()->json(['data' => $this->entry($log)]);
    }

    /** Switches an event on or off: one switched off is not sent by any channel. */
    public function event(Request $request, SiteSettings $settings, string $event): JsonResponse
    {
        Gate::authorize(Permission::MessagesManage->value);
        $on = $request->validate(['enabled' => ['required', 'boolean']])['enabled'];
        $off = collect($settings->group('messages')['events_off'] ?? [])->reject(fn ($e) => $e === $event);
        $settings->put('messages', ['events_off' => ($on ? $off : $off->push($event))->values()->all()]);

        return response()->json(['data' => ['event' => $event, 'enabled' => $on]]);
    }

    /** What the customer was sent about an order. */
    public function forOrder(Order $order): JsonResponse
    {
        Gate::authorize(Permission::OrdersView->value);

        return response()->json(['data' => MessageLog::query()->with('sender:id,name')->where('about_type', $order->getMorphClass())->where('about_id', $order->id)
            ->latest('id')->get()->map(fn (MessageLog $l) => $this->entry($l))]);
    }

    /** Switches channels on and off. */
    public function channels(Request $request, SiteSettings $settings): JsonResponse
    {
        Gate::authorize(Permission::MessagesManage->value);
        $data = $request->validate(collect(MessageChannel::cases())->mapWithKeys(fn (MessageChannel $c) => [$c->setting() => ['sometimes', 'boolean']])->all());
        $settings->put('messages', $data);

        return response()->json(['data' => $settings->group('messages')]);
    }

    /** What was sent, newest first. Filters: `channel`, `status`, `event`, `search` (phone or address). */
    public function log(Request $request): JsonResponse
    {
        Gate::authorize(Permission::MessagesView->value);

        $page = QueryBuilder::for(MessageLog::query()->with('sender:id,name'))
            ->allowedFilters(
                AllowedFilter::exact('channel'),
                AllowedFilter::exact('status'),
                AllowedFilter::exact('event'),
                AllowedFilter::callback('search', function (Builder $q, $value) {
                    $text = TextSearch::typed($value);
                    $digits = preg_replace('/\D/', '', $text);
                    $q->where(fn (Builder $w) => $w->where('recipient', 'ilike', TextSearch::like($text))->when(strlen($digits) >= 3, fn (Builder $w) => $w->orWhere('recipient', 'like', "%{$digits}%")));
                })->delimiter(''),
            )
            ->defaultSort('-id')
            ->paginate($this->perPage($request))
            ->withQueryString();

        return response()->json([
            'data' => collect($page->items())->map(fn (MessageLog $l) => $this->entry($l)),
            'meta' => ['current_page' => $page->currentPage(), 'last_page' => $page->lastPage(), 'per_page' => $page->perPage(), 'total' => $page->total(),
                'failed' => MessageLog::query()->where('status', MessageStatus::Failed)->where('created_at', '>=', now()->subDays(7))->count()],
        ]);
    }

    private function template(MessageTemplate $t): array
    {
        return ['event' => $t->event, 'channel' => $t->channel, 'locale' => $t->locale, 'subject' => $t->subject, 'body' => $t->body, 'is_active' => $t->is_active, 'updated_at' => $t->updated_at];
    }

    private function entry(MessageLog $l): array
    {
        return [
            'id' => $l->id, 'event' => $l->event, 'channel' => $l->channel, 'locale' => $l->locale, 'recipient' => $l->recipient,
            'subject' => $l->subject, 'body' => $l->body, 'status' => $l->status, 'error' => $l->error,
            'about' => $l->about_type === 'order' ? ['type' => 'order', 'id' => $l->about_id] : null,
            'sent_by' => $l->sent_by ? ['id' => $l->sent_by, 'name' => $l->sender?->name] : null,
            'sent_at' => $l->sent_at, 'created_at' => $l->created_at,
        ];
    }
}
