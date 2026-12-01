<?php

// Posts to the staff's Telegram group (App\Messaging\StaffAlerts).
return [
    'new_order' => 'Yeni sifariş №:number',
    'source' => ['site' => 'saytdan', 'phone' => 'telefonla', 'instagram' => 'Instagram-dan', 'whatsapp' => 'WhatsApp-dan', 'shop' => 'mağazada'],
    'pickup' => 'Özün götür',
    'ask_recipient' => 'ünvanı alıcıdan dəqiqləşdirin',
    'when' => 'Vaxt',
    'address' => 'Ünvan',
    'customer' => 'Müştəri',
    'partner' => 'Topdan',
    'recipient' => 'Alıcı',
    'comment' => 'Şərh',
    'open' => 'Sifarişi aç',
    'test' => 'Bot əlaqədədir: yeni sifarişlər bura gələcək.',
    'photo_hint' => 'Hazır buket: bu posta şəkillə cavab verin — alıcı onu sifariş səhifəsində görəcək.',
    'photo_saved' => 'Şəkil №:number sifarişinə əlavə olundu.',
    'photo_replaced' => '№:number sifarişinin şəkli dəyişdirildi.',
    'photo_unknown' => 'Bu şəklin hansı sifarişə aid olduğunu anlamadım. Sifarişin postuna şəkillə cavab verin.',
    'photo_cancelled' => '№:number sifarişi ləğv edilib — şəkil əlavə olunmadı.',
    'photo_failed' => 'Şəkli saxlamaq alınmadı. Yenidən cəhd edin.',
    'photo_forbidden' => 'Şəkil qəbul olunmadı: bu Telegram sifarişlərlə işləyən əməkdaşa bağlı deyil. Telegram ID-niz: :id — administrator onu admin paneldə əməkdaşın kartına yazır («Əməkdaşlar»).',
    'photo_anonymous' => 'Qrup adından göndərilən şəkil qəbul olunmur: öz adınızdan göndərin.',
];
