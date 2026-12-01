<?php

namespace Tests\Feature\Orders;

use App\Enums\Permission;
use App\Jobs\HandleTelegramUpdate;
use App\Messaging\Contracts\TelegramSender;
use App\Messaging\Telegram\TelegramInbox;
use App\Models\Category;
use App\Models\Order;
use App\Models\Product;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class BouquetPhotoTest extends TestCase
{
    use RefreshDatabase;

    private const GROUP = '-100777';

    /** The florist's Telegram account, as in photo(). */
    private const FLORIST = 5;

    private Product $bouquet;

    protected function setUp(): void
    {
        parent::setUp();
        $this->travelTo(CarbonImmutable::parse('2026-12-01 06:00:00', 'UTC'));
        config(['telegram.token' => 'T0KEN', 'telegram.chat_id' => self::GROUP, 'telegram.locale' => 'ru', 'telegram.webhook_secret' => 'S3CRET']);
        Storage::fake('public');
        $category = Category::create(['name' => ['az' => 'Buketlər']]);
        $this->bouquet = Product::create(['type' => 'bouquet', 'name' => ['az' => 'Zəriflik'], 'category_id' => $category->id, 'price' => 8500]);
    }

    /** Placed by a florist whose card holds their Telegram account (the first one placed). */
    private function order(): Order
    {
        $staff = $this->actingAsStaff(Permission::OrdersView, Permission::OrdersCreate, Permission::OrdersStatus);
        if (! User::query()->where('telegram_id', self::FLORIST)->exists()) {
            $staff->update(['telegram_id' => self::FLORIST]);
        }
        $id = $this->postJson('/api/v1/admin/orders', [
            'source' => 'phone', 'customer' => ['name' => 'Aysel', 'phone' => '+994501112233'], 'fulfilment' => 'pickup',
            'delivery_date' => '2026-12-02', 'items' => [['product_id' => $this->bouquet->id]],
        ])->assertCreated()->json('data.id');

        return Order::query()->findOrFail($id);
    }

    /** Telegram answers getFile and hands over a real JPEG. */
    private function telegramHasThePhoto(): void
    {
        $image = imagecreatetruecolor(900, 1200);
        ob_start();
        imagejpeg($image);
        $jpeg = (string) ob_get_clean();

        Http::fake([
            'api.telegram.org/botT0KEN/getFile' => Http::response(['ok' => true, 'result' => ['file_id' => 'big', 'file_path' => 'photos/file_1.jpg']]),
            'api.telegram.org/file/botT0KEN/photos/file_1.jpg' => Http::response($jpeg, 200, ['Content-Type' => 'image/jpeg']),
        ]);
    }

    /** A photo in the group, as Telegram delivers it: small and big sizes of it. */
    private function photo(array $message = []): array
    {
        return ['update_id' => 1, 'message' => array_replace([
            'message_id' => 900,
            'chat' => ['id' => (int) self::GROUP, 'type' => 'supergroup'],
            'from' => ['id' => self::FLORIST, 'first_name' => 'Leyla', 'last_name' => 'F.'],
            'photo' => [
                ['file_id' => 'small', 'width' => 90, 'height' => 120],
                ['file_id' => 'big', 'width' => 960, 'height' => 1280],
            ],
        ], $message)];
    }

    private function telegram(): object
    {
        return app(TelegramSender::class);
    }

    public function test_the_florist_replies_to_the_orders_post_with_a_photo(): void
    {
        $order = $this->order();
        // The post about the new order is remembered by its id in the group, and asks for the photo.
        $post = $this->telegram()->sent[0];
        $this->assertSame($post['id'], $order->telegram_message_id);
        $this->assertStringContainsString('ответьте на этот пост фотографией', $post['html']);

        $this->telegramHasThePhoto();
        app(TelegramInbox::class)->handle($this->photo(['reply_to_message' => ['message_id' => $post['id']]]));

        $media = $order->fresh()->getFirstMedia('bouquet');
        $this->assertNotNull($media);
        Http::assertSent(fn ($r) => str_ends_with($r->url(), '/getFile') && $r['file_id'] === 'big');
        $this->assertSame([['to' => 900, 'html' => "Фото добавлено к заказу №{$order->number}."]], $this->telegram()->replies);

        // The customer sees it on the order's page; the panel too, with who sent it.
        $url = $this->getJson("/api/v1/store/orders/{$order->public_token}")->assertOk()->json('data.bouquet_photo');
        $this->assertStringEndsWith('.webp', $url);
        $this->assertStringNotContainsString('file_1', $url);
        $this->getJson("/api/v1/admin/orders/{$order->id}")->assertJsonPath('data.bouquet_photo.id', $media->id);
        // In the history as the staff member whose Telegram it is.
        $this->assertDatabaseHas('activity_log', ['subject_id' => $order->id, 'description' => 'bouquet_photo', 'causer_id' => User::query()->where('telegram_id', self::FLORIST)->value('id')]);

        // A second one replaces it.
        app(TelegramInbox::class)->handle($this->photo(['message_id' => 901, 'reply_to_message' => ['message_id' => $post['id']]]));
        $this->assertCount(1, $order->fresh()->getMedia('bouquet'));
        $this->assertSame("Фото к заказу №{$order->number} заменено.", $this->telegram()->replies[1]['html']);
    }

    public function test_only_staff_who_work_the_orders_send_photos_from_telegram(): void
    {
        $order = $this->order();
        $reply = ['reply_to_message' => ['message_id' => $order->telegram_message_id]];
        Http::fake();

        // In the group, but nobody's Telegram: the bot tells them their id, to put in a staff card.
        app(TelegramInbox::class)->handle($this->photo([...$reply, 'from' => ['id' => 42, 'first_name' => 'Kimsə']]));
        $this->assertStringContainsString('Ваш Telegram ID: 42', $this->telegram()->replies[0]['html']);

        // A staff member who only sees orders; one switched off; an admin posting as the group.
        $viewer = User::factory()->create(['telegram_id' => 43]);
        $viewer->givePermissionTo(Permission::OrdersView->value);
        User::factory()->create(['telegram_id' => 44, 'is_super_admin' => true, 'is_active' => false]);
        app(TelegramInbox::class)->handle($this->photo([...$reply, 'from' => ['id' => 43]]));
        app(TelegramInbox::class)->handle($this->photo([...$reply, 'from' => ['id' => 44]]));
        app(TelegramInbox::class)->handle($this->photo([...$reply, 'from' => ['id' => 1087968824], 'sender_chat' => ['id' => (int) self::GROUP]]));

        Http::assertNothingSent();
        $this->assertNull($order->fresh()->getFirstMedia('bouquet'));
        $this->assertStringContainsString('ID: 43', $this->telegram()->replies[1]['html']);
        $this->assertStringContainsString('ID: 44', $this->telegram()->replies[2]['html']);
        $this->assertStringStartsWith('Фото от имени группы', $this->telegram()->replies[3]['html']);
    }

    public function test_a_photo_finds_its_order_by_the_caption_or_says_it_did_not(): void
    {
        $order = $this->order();
        $this->telegramHasThePhoto();

        app(TelegramInbox::class)->handle($this->photo(['caption' => "№{$order->number} готов"]));
        $this->assertNotNull($order->fresh()->getFirstMedia('bouquet'));

        // Neither a reply to an order's post nor a number: the bot says so, nothing is kept.
        app(TelegramInbox::class)->handle($this->photo(['message_id' => 902, 'reply_to_message' => ['message_id' => 1]]));
        $this->assertSame(902, $this->telegram()->replies[1]['to']);
        $this->assertStringStartsWith('Не понял', $this->telegram()->replies[1]['html']);
    }

    public function test_after_a_move_to_another_group_the_reply_finds_the_newest_order(): void
    {
        $old = $this->order();
        $new = $this->order();
        // The new group counts its posts from the start again: the same id as an old order's post.
        Order::query()->whereKey($old->id)->update(['telegram_message_id' => 7]);
        Order::query()->whereKey($new->id)->update(['telegram_message_id' => 7]);
        $this->telegramHasThePhoto();

        app(TelegramInbox::class)->handle($this->photo(['reply_to_message' => ['message_id' => 7]]));

        $this->assertNotNull($new->fresh()->getFirstMedia('bouquet'));
        $this->assertNull($old->fresh()->getFirstMedia('bouquet'));
    }

    public function test_a_picture_too_big_to_resize_is_refused(): void
    {
        $order = $this->order();
        // A PNG that says it is 10000×10000: tiny as a file, 400 MB once unpacked.
        $ihdr = 'IHDR'.pack('NNCCCCC', 10000, 10000, 8, 2, 0, 0, 0);
        $png = "\x89PNG\r\n\x1a\n".pack('N', 13).$ihdr.pack('N', crc32($ihdr)).pack('N', 0).'IEND'.pack('N', crc32('IEND'));

        $this->postJson("/api/v1/admin/orders/{$order->id}/bouquet-photo", ['image' => UploadedFile::fake()->createWithContent('b.png', $png)])
            ->assertUnprocessable()->assertJsonValidationErrors('image');
        $this->assertNull($order->fresh()->getFirstMedia('bouquet'));
    }

    public function test_the_bot_leaves_alone_what_is_not_a_photo_from_the_group(): void
    {
        $order = $this->order();
        $post = $this->telegram()->sent[0]['id'];
        Http::fake();

        // Another chat, a text reply, a file that is not an image.
        app(TelegramInbox::class)->handle($this->photo(['chat' => ['id' => -100999], 'reply_to_message' => ['message_id' => $post]]));
        app(TelegramInbox::class)->handle(['update_id' => 2, 'message' => ['message_id' => 903, 'chat' => ['id' => (int) self::GROUP], 'text' => 'ок', 'reply_to_message' => ['message_id' => $post]]]);
        app(TelegramInbox::class)->handle($this->photo(['photo' => null, 'document' => ['file_id' => 'x', 'mime_type' => 'application/pdf'], 'reply_to_message' => ['message_id' => $post]]));

        Http::assertNothingSent();
        $this->assertSame([], $this->telegram()->replies);
        $this->assertNull($order->fresh()->getFirstMedia('bouquet'));
    }

    public function test_a_cancelled_order_takes_no_photo(): void
    {
        $order = $this->order();
        $this->postJson("/api/v1/admin/orders/{$order->id}/status", ['status' => 'cancelled', 'reason' => 'Передумали'])->assertOk();
        Http::fake();

        app(TelegramInbox::class)->handle($this->photo(['reply_to_message' => ['message_id' => $order->telegram_message_id]]));

        Http::assertNothingSent();
        $this->assertSame("Заказ №{$order->number} отменён — фото не добавлено.", $this->telegram()->replies[0]['html']);
        $this->postJson("/api/v1/admin/orders/{$order->id}/bouquet-photo", ['image' => UploadedFile::fake()->image('b.jpg', 800, 1000)])
            ->assertUnprocessable()->assertJsonValidationErrors('image');
    }

    public function test_the_webhook_takes_only_telegrams_calls(): void
    {
        Queue::fake();
        $update = $this->photo();

        $this->postJson('/api/telegram/webhook', $update)->assertForbidden();
        $this->postJson('/api/telegram/webhook', $update, ['X-Telegram-Bot-Api-Secret-Token' => 'wrong'])->assertForbidden();
        $this->postJson('/api/telegram/webhook', $update, ['X-Telegram-Bot-Api-Secret-Token' => 'S3CRET'])->assertOk();
        Queue::assertPushed(HandleTelegramUpdate::class, fn (HandleTelegramUpdate $job) => $job->update === $update);

        // Without a secret set, nothing gets in.
        config(['telegram.webhook_secret' => null]);
        $this->postJson('/api/telegram/webhook', $update, ['X-Telegram-Bot-Api-Secret-Token' => ''])->assertForbidden();
    }

    public function test_the_photo_is_put_in_and_removed_in_the_panel(): void
    {
        $order = $this->order();

        $this->postJson("/api/v1/admin/orders/{$order->id}/bouquet-photo", ['image' => UploadedFile::fake()->image('b.jpg', 800, 1000)])->assertOk()
            ->assertJsonPath('data.bouquet_photo.name', fn (string $name) => $name !== 'b.jpg');
        $this->assertNotNull($this->getJson("/api/v1/store/orders/{$order->public_token}")->json('data.bouquet_photo'));

        $this->deleteJson("/api/v1/admin/orders/{$order->id}/bouquet-photo")->assertOk()->assertJsonPath('data.bouquet_photo', null);
        $this->assertNull($this->getJson("/api/v1/store/orders/{$order->public_token}")->json('data.bouquet_photo'));

        // Seeing orders is not enough.
        $this->actingAsStaff(Permission::OrdersView);
        $this->postJson("/api/v1/admin/orders/{$order->id}/bouquet-photo", ['image' => UploadedFile::fake()->image('b.jpg', 800, 1000)])->assertForbidden();
        $this->deleteJson("/api/v1/admin/orders/{$order->id}/bouquet-photo")->assertForbidden();
    }
}
