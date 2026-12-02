<?php

namespace App\Notifications;

use App\Models\User;
use App\Support\SiteSettings;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

/**
 * "You are invited to the panel": a link where the new staff member sets their own password and is signed in.
 * Sent from the queue, after the staff member is saved. The job carries no secret (nothing in Redis or failed_jobs): the
 * link is read from the person when the mail goes out, so it is always the current one, and nothing is sent once the
 * invitation is accepted, expired or the person switched off.
 */
class InvitationNotification extends Notification implements ShouldQueue
{
    use Queueable;

    public function __construct(public readonly ?string $invitedBy = null)
    {
        $this->afterCommit();
    }

    /** @return list<string> */
    public function via(User $notifiable): array
    {
        return ['mail'];
    }

    public function shouldSend(User $notifiable, string $channel): bool
    {
        return $notifiable->is_active && $notifiable->isInvited() && $notifiable->inviteUrl() !== null;
    }

    public function toMail(User $notifiable): MailMessage
    {
        $shop = app(SiteSettings::class)->shopName();

        return (new MailMessage)
            ->subject(__('admin.mail.invite_subject', ['shop' => $shop]))
            ->greeting(__('admin.mail.invite_greeting', ['name' => $notifiable->name]))
            ->line($this->invitedBy
                ? __('admin.mail.invite_intro_by', ['name' => $this->invitedBy, 'shop' => $shop])
                : __('admin.mail.invite_intro', ['shop' => $shop]))
            ->line(__('admin.mail.invite_login', ['email' => $notifiable->email]))
            ->action(__('admin.mail.invite_action'), (string) $notifiable->inviteUrl())
            ->line(__('admin.mail.invite_expire', ['count' => User::INVITE_DAYS]))
            ->line(__('admin.mail.invite_outro'));
    }

    /** Written in the language the person will use in the panel. */
    public function locale($notifiable): string
    {
        return $notifiable->locale->value;
    }
}
