<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * The site's text pages (2026-11-29): delivery and payment, about the shop, exchange and refund, privacy, terms —
 * written by the owner in the panel, linked in the footer. They come as drafts, switched off: what is in [brackets]
 * only the owner knows, and nothing goes on the site before they have read it.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('pages', function (Blueprint $table) {
            $table->id();
            $table->json('name');
            $table->json('slug');
            // Markdown: headings, lists, bold, links.
            $table->json('body')->nullable();
            // Under the text: the delivery zones with their prices and the payment methods, as they are today.
            $table->boolean('show_delivery')->default(false);
            $table->boolean('is_active')->default(false);
            $table->unsignedInteger('position')->default(0)->index();
            $table->timestamps();
        });

        $now = now();
        foreach ($this->drafts() as $i => $page) {
            DB::table('pages')->insert([
                'name' => json_encode($page['name'], JSON_UNESCAPED_UNICODE),
                'slug' => json_encode($page['slug'], JSON_UNESCAPED_UNICODE),
                'body' => json_encode($page['body'], JSON_UNESCAPED_UNICODE),
                'show_delivery' => $page['show_delivery'] ?? false,
                'is_active' => false,
                'position' => $i + 1,
                'created_at' => $now,
                'updated_at' => $now,
            ]);
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('pages');
    }

    /** @return list<array{name: array, slug: array, body: array, show_delivery?: bool}> */
    private function drafts(): array
    {
        return [
            [
                'name' => ['az' => 'Çatdırılma və ödəniş', 'ru' => 'Доставка и оплата'],
                'slug' => ['az' => 'catdirilma-ve-odenis', 'ru' => 'dostavka-i-oplata'],
                'show_delivery' => true,
                'body' => [
                    'ru' => <<<'MD'
                    ## Доставка

                    Доставляем по Баку в выбранный вами интервал времени. Район и время вы выбираете при оформлении заказа, а точный адрес уточнит менеджер — он перезвонит после заказа.

                    Можно не знать адрес получателя: отметьте «Уточнить адрес у получателя», и мы сами свяжемся с ним.

                    ## Самовывоз

                    Заберите заказ сами: [адрес магазина], [часы работы].
                    MD,
                    'az' => <<<'MD'
                    ## Çatdırılma

                    Bakı üzrə seçdiyiniz vaxt aralığında çatdırırıq. Rayonu və vaxtı sifariş zamanı seçirsiniz, dəqiq ünvanı isə menecer sifarişdən sonra zəng edib dəqiqləşdirəcək.

                    Alıcının ünvanını bilmirsinizsə, «Ünvanı alıcıdan soruşun» seçin — onunla özümüz əlaqə saxlayacağıq.

                    ## Özün götür

                    Sifarişi özünüz götürə bilərsiniz: [mağazanın ünvanı], [iş saatları].
                    MD,
                ],
            ],
            [
                'name' => ['az' => 'Haqqımızda', 'ru' => 'О магазине'],
                'slug' => ['az' => 'haqqimizda', 'ru' => 'o-magazine'],
                'body' => [
                    'ru' => <<<'MD'
                    **[Название магазина]** — [пара предложений о магазине: с какого года работаете, свои теплицы или закупка, чем отличаетесь].

                    ## Для бизнеса

                    Продаём цветы оптом магазинам, флористам, отелям и организаторам мероприятий. [Как стать партнёром — позвонить или написать.]
                    MD,
                    'az' => <<<'MD'
                    **[Mağazanın adı]** — [mağaza haqqında bir neçə cümlə: neçənci ildən işləyirsiniz, öz istixanalarınız var, ya alış, nə ilə fərqlənirsiniz].

                    ## Biznes üçün

                    Mağazalara, floristlərə, otellərə və tədbir təşkilatçılarına topdan gül satırıq. [Tərəfdaş olmaq üçün — zəng edin və ya yazın.]
                    MD,
                ],
            ],
            [
                'name' => ['az' => 'Dəyişdirmə və qaytarma', 'ru' => 'Замена и возврат'],
                'slug' => ['az' => 'deyisdirme-ve-qaytarma', 'ru' => 'zamena-i-vozvrat'],
                'body' => [
                    'ru' => <<<'MD'
                    Если букет не понравился или с ним что-то не так, напишите или позвоните нам [в течение какого срока] после получения и пришлите фото.

                    ## Когда заменим букет

                    - [например: цветы завяли раньше обещанного срока]
                    - [букет не совпадает с заказанным]

                    ## Возврат денег

                    [Когда и как возвращаете деньги: наличными, на карту, за сколько дней.]

                    Живые цветы — товар надлежащего качества с ограниченным сроком годности, поэтому вернуть букет просто так, если он не подошёл, нельзя.
                    MD,
                    'az' => <<<'MD'
                    Buket xoşunuza gəlməyibsə və ya onda nəsə qaydasında deyilsə, aldıqdan sonra [neçə müddət ərzində] bizə yazın və ya zəng edin, şəklini göndərin.

                    ## Buketi nə vaxt dəyişirik

                    - [məsələn: güllər vəd olunan müddətdən tez solub]
                    - [buket sifariş olunana uyğun deyil]

                    ## Pulun qaytarılması

                    [Pulu nə vaxt və necə qaytarırsınız: nağd, karta, neçə günə.]

                    Təzə güllər məhdud saxlanma müddəti olan məhsuldur, ona görə uyğun gəlmədiyi üçün buketi sadəcə qaytarmaq olmur.
                    MD,
                ],
            ],
            [
                'name' => ['az' => 'Məxfilik siyasəti', 'ru' => 'Политика конфиденциальности'],
                'slug' => ['az' => 'mexfilik-siyaseti', 'ru' => 'politika-konfidencialnosti'],
                'body' => [
                    'ru' => <<<'MD'
                    Здесь описано, какие данные мы получаем, когда вы заказываете цветы на сайте, и что с ними делаем.

                    ## Что мы получаем

                    - Ваши имя и телефон — чтобы связаться по заказу.
                    - Адрес доставки, имя и телефон получателя, комментарий к заказу — чтобы доставить заказ.
                    - Состав заказа и его сумму.

                    Корзина, а также ваши имя и телефон для следующего заказа хранятся только в вашем браузере.

                    ## Зачем

                    Только чтобы принять, собрать и доставить заказ и сообщить вам о нём: SMS, WhatsApp или письмом. Рекламу на ваш номер мы не присылаем.

                    ## Кому передаём

                    Никому, кроме курьера, который везёт заказ, и сервисов, которые доставляют наши сообщения. Данные не продаём.

                    ## Статистика сайта

                    [Если подключены Google Analytics, Яндекс Метрика или Meta Pixel — указать: сайт собирает обезличенную статистику посещений с помощью этих сервисов.]

                    ## Как удалить данные

                    Напишите или позвоните нам: [телефон, email]. Удалим данные о вас, кроме тех, что нужно хранить по закону.

                    [Название юридического лица, VÖEN, адрес.]
                    MD,
                    'az' => <<<'MD'
                    Burada saytda gül sifariş edərkən hansı məlumatları aldığımız və onlarla nə etdiyimiz yazılıb.

                    ## Nə alırıq

                    - Adınız və telefonunuz — sifarişlə bağlı əlaqə üçün.
                    - Çatdırılma ünvanı, alıcının adı və telefonu, sifarişə şərh — sifarişi çatdırmaq üçün.
                    - Sifarişin tərkibi və məbləği.

                    Səbət, həmçinin növbəti sifariş üçün adınız və telefonunuz yalnız brauzerinizdə saxlanılır.

                    ## Nə üçün

                    Yalnız sifarişi qəbul etmək, yığmaq, çatdırmaq və sizə onun haqqında xəbər vermək üçün: SMS, WhatsApp və ya məktubla. Nömrənizə reklam göndərmirik.

                    ## Kimə veririk

                    Sifarişi aparan kuryerdən və mesajlarımızı çatdıran xidmətlərdən başqa heç kimə. Məlumatları satmırıq.

                    ## Saytın statistikası

                    [Google Analytics, Yandex Metrika və ya Meta Pixel qoşulubsa — qeyd edin: sayt bu xidmətlər vasitəsilə ziyarətlərin anonim statistikasını toplayır.]

                    ## Məlumatları necə silmək olar

                    Bizə yazın və ya zəng edin: [telefon, email]. Qanunla saxlanılmalı olanlardan başqa sizin haqqınızda məlumatları siləcəyik.

                    [Hüquqi şəxsin adı, VÖEN, ünvan.]
                    MD,
                ],
            ],
            [
                'name' => ['az' => 'Sifariş şərtləri', 'ru' => 'Условия заказа'],
                'slug' => ['az' => 'sifaris-sertleri', 'ru' => 'usloviya-zakaza'],
                'body' => [
                    'ru' => <<<'MD'
                    Оформляя заказ на сайте, вы соглашаетесь с этими условиями.

                    ## Заказ

                    Заказ принят, когда вы получили его номер. Менеджер может позвонить, чтобы уточнить адрес или детали.

                    ## Цены

                    Цены на сайте указаны в манатах. Итог заказа — тот, что был на кнопке при оформлении; доставка считается по району и интервалу.

                    ## Состав букета

                    Букет собирают по фото, но цветы живые: оттенок, размер бутонов и упаковка могут немного отличаться. Если какого-то цветка нет, флорист заменит его похожим той же стоимости [или позвонит вам].

                    ## Отмена

                    [До какого времени можно отменить заказ бесплатно.]

                    ## Продавец

                    [Название юридического лица, VÖEN, адрес, телефон.]
                    MD,
                    'az' => <<<'MD'
                    Saytda sifariş verməklə bu şərtlərlə razılaşırsınız.

                    ## Sifariş

                    Sifarişin nömrəsini aldığınız an o qəbul olunub. Menecer ünvanı və ya detalları dəqiqləşdirmək üçün zəng edə bilər.

                    ## Qiymətlər

                    Saytda qiymətlər manatla göstərilib. Sifarişin yekunu — rəsmiləşdirmə zamanı düymədə olan məbləğdir; çatdırılma rayon və vaxt aralığına görə hesablanır.

                    ## Buketin tərkibi

                    Buket şəkil üzrə yığılır, amma güllər canlıdır: çalar, qönçələrin ölçüsü və qablaşdırma bir az fərqlənə bilər. Hansısa gül olmasa, florist onu eyni dəyərdə oxşarı ilə əvəz edəcək [və ya sizə zəng edəcək].

                    ## Ləğv

                    [Sifarişi nə vaxta qədər pulsuz ləğv etmək olar.]

                    ## Satıcı

                    [Hüquqi şəxsin adı, VÖEN, ünvan, telefon.]
                    MD,
                ],
            ],
        ];
    }
};
