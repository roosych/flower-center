<?php

namespace App\Console\Commands;

use App\Models\User;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Throwable;

/**
 * The one command to set the API up or bring it up to date, after the first deploy and after every one since.
 * Each step is safe to repeat. New steps that a deploy needs (a sync, a cache, a link) go here, not in a checklist.
 */
#[Signature('app:install {--force : Do not ask for confirmation in production} {--fresh : Drop every table first (local only)}')]
#[Description('Set the application up or bring it up to date: migrations, permissions, the first admin, storage link, caches')]
class InstallCommand extends Command
{
    public function handle(): int
    {
        $production = app()->isProduction();

        if ($production && $this->option('fresh')) {
            $this->error('--fresh is for local environments only.');

            return self::FAILURE;
        }

        $this->info('Installing for the '.app()->environment().' environment.');

        if (! $this->checkKey($production) || ! $this->checkDatabase()) {
            return self::FAILURE;
        }

        if ($production) {
            $this->warnAboutSettings();

            if (! $this->option('force') && ! $this->confirm('Migrate and cache the configuration on this production server?')) {
                return self::FAILURE;
            }
        }

        $steps = [
            'Migrating the database' => fn () => $this->artisan($this->option('fresh') ? 'migrate:fresh' : 'migrate', ['--force' => true]),
            // The permissions live in App\Enums\Permission; the database gets the new ones and loses the dropped ones.
            'Syncing permissions from code' => fn () => $this->artisan('permissions:sync'),
            // The first person with full access (ADMIN_EMAIL / ADMIN_PASSWORD); an existing one is left as it is.
            'Making sure the first admin exists' => fn () => $this->artisan('db:seed', ['--class' => 'DatabaseSeeder', '--force' => true]),
            // Photos are served from storage/app/public through public/storage.
            'Linking public storage' => fn () => is_link(public_path('storage')) || $this->artisan('storage:link'),
            'Resetting the permission cache' => fn () => $this->artisan('permission:cache-reset'),
            // Production reads cached configuration, routes and events; locally they are dropped so edits show at once.
            $production ? 'Caching configuration, routes and events' : 'Clearing caches' => fn () => $this->artisan($production ? 'optimize' : 'optimize:clear'),
            'Telling queue workers to restart' => fn () => $this->artisan('queue:restart'),
        ];

        foreach ($steps as $title => $step) {
            $ok = false;
            $this->components->task($title, function () use ($step, &$ok) {
                return $ok = (bool) $step();
            });
            if (! $ok) {
                $this->error("Stopped: \"{$title}\" failed. Run it by hand to see why.");

                return self::FAILURE;
            }
        }

        if ($production && $this->defaultAdminPassword()) {
            $this->components->warn('The first admin still has the default password: sign in and change it.');
        }

        $this->newLine();
        $this->info('Done. Keep running a queue worker (`php artisan queue:work`).');

        return self::SUCCESS;
    }

    private function artisan(string $command, array $arguments = []): bool
    {
        return $this->callSilently($command, $arguments) === self::SUCCESS;
    }

    /** A missing key is made on a local machine, but never guessed on a server where existing data may depend on it. */
    private function checkKey(bool $production): bool
    {
        if (config('app.key')) {
            return true;
        }

        if ($production) {
            $this->error('APP_KEY is empty. Set it in the environment (php artisan key:generate --show) before installing.');

            return false;
        }

        $this->callSilently('key:generate');
        $this->components->info('Generated APP_KEY. Run the command again so it is picked up.');

        return false;
    }

    private function checkDatabase(): bool
    {
        try {
            DB::connection()->getPdo();

            return true;
        } catch (Throwable $e) {
            $this->error('Cannot reach the database: '.$e->getMessage());

            return false;
        }
    }

    private function defaultAdminPassword(): bool
    {
        $admin = User::query()->where('email', mb_strtolower((string) env('ADMIN_EMAIL', 'admin@example.com')))->first();

        return $admin !== null && Hash::check('password1', $admin->password);
    }

    /** What a server must not keep from a development setup; none of it stops the install. */
    private function warnAboutSettings(): void
    {
        $warnings = array_filter([
            config('app.debug') ? 'APP_DEBUG is on: errors show internals to visitors.' : null,
            in_array(config('mail.default'), ['log', 'array'], true) ? 'MAIL_MAILER is "'.config('mail.default').'": password reset emails will not be delivered.' : null,
            in_array(config('sms.driver'), ['log', 'array'], true) ? 'SMS_DRIVER is "'.config('sms.driver').'": partners will not get their sign-in codes.' : null,
            config('telegram.driver') !== 'bot' || ! config('telegram.chat_id') ? 'Telegram is not set up (TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID): new orders will not reach the staff group.' : null,
            str_contains((string) config('app.storefront_url'), 'localhost') ? 'STOREFRONT_URL points to localhost: sitemap and SEO links will be wrong.' : null,
            blank(config('app.storefront_key')) ? 'STOREFRONT_KEY is empty: the storefront shares one request limit for all visitors (the site goes down under load). Set the same value in the storefront\'s .env.' : null,
            config('app.trusted_proxies') === [] ? 'TRUSTED_PROXIES is empty: rate limits will count the web server, not each visitor.' : null,
        ]);

        foreach ($warnings as $warning) {
            $this->components->warn($warning);
        }
    }
}
