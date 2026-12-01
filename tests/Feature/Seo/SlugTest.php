<?php

namespace Tests\Feature\Seo;

use App\Models\Concerns\HasSlugHistory;
use App\Models\SlugRedirect;
use App\Support\Slugger;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\Relation;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Schema;
use Spatie\Sluggable\HasTranslatableSlug;
use Spatie\Sluggable\SlugOptions;
use Spatie\Translatable\HasTranslations;
use Tests\TestCase;

class SlugTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        Schema::create('test_pages', function (Blueprint $table) {
            $table->id();
            $table->jsonb('name');
            $table->jsonb('slug');
            $table->timestamps();
        });
        Relation::morphMap(['test_page' => TestPage::class]);
    }

    public function test_each_language_is_transliterated_by_its_rules(): void
    {
        $this->assertSame('qirmizi-guller-buketi', Slugger::make('Qırmızı güllər buketi', 'az'));
        $this->assertSame('cicekler-ucun-sebet', Slugger::make('Çiçəklər üçün səbət', 'az'));
        $this->assertSame('buket-iz-101-rozy', Slugger::make('Букет из 101 розы', 'ru'));
        $this->assertSame('pionovidnye-rozy', Slugger::make('Пионовидные розы!', 'ru'));
    }

    public function test_slugs_are_made_per_language_and_kept_unique(): void
    {
        $first = TestPage::create(['name' => ['az' => 'Güllər', 'ru' => 'Розы']]);
        $second = TestPage::create(['name' => ['az' => 'Güllər', 'ru' => 'Розы']]);

        $this->assertSame(['az' => 'guller', 'ru' => 'rozy'], $first->getTranslations('slug'));
        $this->assertSame(['az' => 'guller-1', 'ru' => 'rozy-1'], $second->getTranslations('slug'));
    }

    public function test_old_slug_is_kept_for_a_redirect_and_freed_when_taken_again(): void
    {
        $page = TestPage::create(['name' => ['az' => 'Güllər', 'ru' => 'Розы']]);

        $page->update(['name' => ['az' => 'Qızılgüllər', 'ru' => 'Розы']]);
        $this->assertSame('qizilguller', $page->getTranslation('slug', 'az'));
        $this->assertDatabaseHas('slug_redirects', ['model_type' => 'test_page', 'model_id' => $page->id, 'locale' => 'az', 'slug' => 'guller']);
        // Russian did not change: no redirect for it.
        $this->assertSame(1, SlugRedirect::count());

        // Back to the old name: the old address is the page itself again, not a redirect.
        $page->update(['name' => ['az' => 'Güllər', 'ru' => 'Розы']]);
        $this->assertDatabaseMissing('slug_redirects', ['locale' => 'az', 'slug' => 'guller']);
        $this->assertDatabaseHas('slug_redirects', ['locale' => 'az', 'slug' => 'qizilguller']);

        $page->delete();
        $this->assertSame(0, SlugRedirect::count());
    }
}

class TestPage extends Model
{
    use HasSlugHistory, HasTranslatableSlug, HasTranslations;

    protected $table = 'test_pages';

    protected $guarded = [];

    public array $translatable = ['name', 'slug'];

    public function getSlugOptions(): SlugOptions
    {
        return SlugOptions::createWithLocales(['az', 'ru'])
            ->generateSlugsFrom(fn (TestPage $page, string $locale) => Slugger::source($page->getTranslation('name', $locale), $locale))
            ->saveSlugsTo('slug');
    }
}
