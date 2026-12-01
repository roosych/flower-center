<?php

namespace Tests\Feature\Messaging;

use App\Messaging\Telegram\BotTelegramSender;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class TelegramTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        config(['telegram.token' => 'T0KEN', 'telegram.chat_id' => '-100123']);
    }

    private function telegramAnswers(bool $ok = true): void
    {
        Http::fake(['api.telegram.org/*' => $ok
            ? Http::response(['ok' => true, 'result' => []])
            : Http::response(['ok' => false, 'description' => 'Bad Request: chat not found'], 400)]);
    }

    public function test_a_post_goes_as_html_with_a_button(): void
    {
        $this->telegramAnswers();
        (new BotTelegramSender)->send('<b>Новый заказ</b>', ['text' => 'Открыть заказ', 'url' => 'https://admin.example.az/orders/1']);

        Http::assertSent(fn (Request $r) => $r->url() === 'https://api.telegram.org/botT0KEN/sendMessage'
            && $r['chat_id'] === '-100123' && $r['text'] === '<b>Новый заказ</b>' && $r['parse_mode'] === 'HTML'
            && $r['reply_markup']['inline_keyboard'][0][0] === ['text' => 'Открыть заказ', 'url' => 'https://admin.example.az/orders/1']);
    }

    public function test_a_refusal_is_an_error_the_queue_retries(): void
    {
        $this->telegramAnswers(ok: false);

        $this->expectExceptionMessage('Telegram: Bad Request: chat not found');
        (new BotTelegramSender)->send('x');
    }
}
