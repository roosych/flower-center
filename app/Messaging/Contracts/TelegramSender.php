<?php

namespace App\Messaging\Contracts;

/** Posts to the shop's staff group in Telegram, chosen in config/telegram.php. */
interface TelegramSender
{
    /**
     * @param  string  $html  Telegram's HTML: <b>, <i>, <a href>; anything else escaped
     * @param  array{text: string, url: string}|null  $button  a link button under the post
     * @return int|null the post's id in the group (a reply to it is about the same order); null when not posted for real
     */
    public function send(string $html, ?array $button = null): ?int;

    /** A short answer in the group to one of its messages (the florist's photo: taken, or why not). */
    public function reply(int $messageId, string $html): void;
}
