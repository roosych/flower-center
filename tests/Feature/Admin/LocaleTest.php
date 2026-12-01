<?php

namespace Tests\Feature\Admin;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class LocaleTest extends TestCase
{
    use RefreshDatabase;

    public function test_russian_without_header(): void
    {
        $this->postJson('/api/v1/admin/auth/login', [])->assertJsonPath('errors.email.0', 'Заполните поле.');
    }

    public function test_azerbaijani_when_asked(): void
    {
        $this->postJson('/api/v1/admin/auth/login', [], ['Accept-Language' => 'az-AZ,az;q=0.9'])
            ->assertJsonPath('errors.email.0', 'Sahəni doldurun.');
    }

    public function test_unsupported_language_falls_back_to_russian(): void
    {
        $this->postJson('/api/v1/admin/auth/login', [], ['Accept-Language' => 'de'])
            ->assertJsonPath('errors.email.0', 'Заполните поле.');
    }
}
