<?php

namespace App\Notifications;

use App\Models\User;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

/** The password reset email, in the person's panel language, with a link to the admin panel's reset page. */
class ResetPasswordNotification extends Notification implements ShouldQueue
{
    use Queueable;

    public function __construct(#[\SensitiveParameter] public readonly string $token) {}

    /** @return list<string> */
    public function via(User $notifiable): array
    {
        return ['mail'];
    }

    public function toMail(User $notifiable): MailMessage
    {
        // The token in the fragment: never sent to a server, so not in access logs or Referer headers.
        $url = User::panelLink('reset-password', [
            'token' => $this->token,
            'email' => $notifiable->getEmailForPasswordReset(),
        ]);
        $minutes = config('auth.passwords.users.expire');

        return (new MailMessage)
            ->subject(__('admin.mail.reset_subject'))
            ->line(__('admin.mail.reset_intro'))
            ->action(__('admin.mail.reset_action'), $url)
            ->line(__('admin.mail.reset_expire', ['count' => $minutes]))
            ->line(__('admin.mail.reset_outro'));
    }

    /** Written in the language the person uses in the panel. */
    public function locale($notifiable): string
    {
        return $notifiable->locale->value;
    }
}
