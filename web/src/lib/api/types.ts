import type { Locale } from "@/i18n/config";
import type { Translated } from "@/lib/translations";

/** Mirrors App\Enums\Permission on the API. */
export type Permission =
    | "dashboard.view"
    | "users.view"
    | "users.create"
    | "users.update"
    | "users.delete"
    | "roles.view"
    | "roles.create"
    | "roles.update"
    | "roles.delete"
    | "activity.view"
    | "settings.manage"
    | "categories.view"
    | "categories.create"
    | "categories.update"
    | "categories.delete"
    | "tags.view"
    | "tags.create"
    | "tags.update"
    | "tags.delete"
    | "attributes.view"
    | "attributes.create"
    | "attributes.update"
    | "attributes.delete"
    | "products.view"
    | "products.create"
    | "products.update"
    | "products.delete"
    | "delivery.view"
    | "delivery.manage"
    | "orders.view"
    | "orders.create"
    | "orders.update"
    | "orders.status"
    | "payments.view"
    | "payments.manage"
    | "stock.view"
    | "stock.manage"
    | "partners.view"
    | "partners.manage"
    | "partners.payments"
    | "customers.view"
    | "customers.manage"
    | "messages.view"
    | "messages.manage"
    | "stories.manage"
    | "pages.manage"
    | "reports.view";

export interface Role {
    id: number;
    name: string;
    description: string | null;
    users_count?: number;
    permissions?: Permission[];
    created_at: string;
    updated_at: string;
}

export interface User {
    id: number;
    name: string;
    email: string;
    phone: string | null;
    /** Their Telegram account: bouquet photos from the staff group are taken only from it. */
    telegram_id: number | null;
    locale: Locale;
    is_active: boolean;
    is_super_admin: boolean;
    email_verified_at: string | null;
    /** Invited and has not set a password yet (cannot sign in): when the link was sent and until when it works. */
    invitation: { sent_at: string | null; expires_at: string | null } | null;
    last_login_at: string | null;
    created_at: string;
    deleted_at: string | null;
    roles?: Role[];
}

export interface CurrentUser extends User {
    permissions: Permission[];
}

export interface Session {
    id: number;
    device_name: string;
    last_used_at: string | null;
    created_at: string;
    expires_at: string | null;
    is_current: boolean;
}

export interface PermissionGroup {
    group: string;
    label: string;
    permissions: { name: Permission; label: string }[];
}

type Value = string | number | boolean | null | Record<string, unknown> | unknown[];

export interface Activity {
    id: number;
    event: "created" | "updated" | "deleted" | "restored" | string | null;
    description: string;
    subject_type: string | null;
    subject_id: number | null;
    subject_name: string | null;
    causer: { id: number; name: string } | null;
    changes: {
        attributes?: Record<string, Value>;
        old?: Record<string, Value>;
    } | null;
    /** Extra facts of a manual entry (the device signed out, …). */
    properties?: Record<string, Value> | null;
    created_at: string;
}

/** An uploaded image (App\Http\Resources\V1\MediaResource): the original and its ready sizes. */
export interface MediaFile {
    id: number;
    name: string;
    mime_type: string;
    size: number;
    url: string;
    conversions: Record<string, string>;
    alt: Partial<Record<"az" | "ru", string>>;
}

type T = Partial<Record<"az" | "ru", string>> | null;


export interface Settings {
    shop: {
        name: T;
        phone: string | null;
        whatsapp: string | null;
        email: string | null;
        instagram: string | null;
        address: T;
        working_hours: T;
        /** Requisites for documents. */
        legal_name: string | null;
        voen: string | null;
        bank: string | null;
    };
    seo: {
        title_template: T;
        home_title: T;
        home_description: T;
    };
    /** The storefront's accent (buttons, sale prices), #RRGGBB. */
    brand: { accent_color: string };
    marketing: {
        announcement_enabled: boolean;
        announcement_text: T;
        announcement_link: string | null;
        /** The bar's background, #RRGGBB; the site picks black or white text for it. */
        announcement_color: string;
        /** Under the price of flowers (not add-ons): made by hand, may differ from the photo. Empty: no note. */
        photo_note: T;
    };
    /** Counters and site verification: ids only (the storefront builds the snippets). */
    tracking: {
        google_analytics: string | null;
        google_tag_manager: string | null;
        google_verification: string | null;
        yandex_metrika: string | null;
        yandex_verification: string | null;
        meta_pixel: string | null;
        meta_verification: string | null;
        bing_verification: string | null;
    };
    og_image: MediaFile | null;
    /** The logo for the storefront and the panel; null: the one that ships with the code. */
    logo: MediaFile | null;
    /** The browser tab's and home screen's icon; null: the neutral one that ships with the code. */
    favicon: MediaFile | null;
    storefront_url: string;
}

/** GET /brand (public): the panel's name (APP_NAME) and logo; logo null: the round mark `public/logo.png` and the name. */
export type Brand = {
    name: string;
    logo: { url: string; width: number; height: number } | null;
    /** The uploaded icon's sizes; null (or missing in an older answer): public/favicon.ico, icon.png, apple-icon.png. */
    favicon?: { small: string; icon: string; apple: string } | null;
};

/**
 * A storefront page that gathers products (category, occasion, recipient collection): texts and slug in both
 * languages, pictures, icon, order, switches and SEO.
 */
export interface Showcase {
    id: number;
    name: Partial<Record<"az" | "ru", string>>;
    slug: Partial<Record<"az" | "ru", string>>;
    description: T;
    seo_text: T;
    /** A lucide icon name (App\Enums\CategoryIcon). */
    icon: string | null;
    position: number;
    is_active: boolean;
    show_on_home: boolean;
    /** Square photo: home page and menu tiles. */
    image: MediaFile | null;
    /** Wide picture at the top of the page. */
    banner: MediaFile | null;
    seo: {
        title: T;
        description: T;
        noindex: boolean;
        canonical_url: string | null;
    };
    /** The page on the storefront, per language. */
    urls: Record<"az" | "ru", string>;
    created_at: string;
    updated_at: string;
}

/** A catalog section (two levels: top category → subcategory). */
export interface Category extends Showcase {
    parent_id: number | null;
    children_count?: number;
}

export type TagType = "occasion" | "recipient";

/** An occasion ("Birthday") or a recipient collection ("For mom"). */
export interface Tag extends Showcase {
    type: TagType;
}

export type AttributeType = "select" | "multiselect" | "number";

export interface AttributeValue {
    id: number;
    name: Partial<Record<"az" | "ru", string>>;
    code: string;
}

/** A product characteristic: storefront filter and product card line. */
export interface ProductAttribute {
    id: number;
    name: Partial<Record<"az" | "ru", string>>;
    code: string;
    type: AttributeType;
    unit: T;
    is_filterable: boolean;
    is_visible: boolean;
    position: number;
    values: AttributeValue[];
    created_at: string;
    updated_at: string;
}

export type ProductType = "bouquet" | "constructor" | "addon" | "mix";

/** What the default choice costs today, in qəpik. */
export interface Quote {
    base: number;
    price: number;
    sale_percent: number | null;
    discount_source: DiscountSource | null;
    stems: number | null;
}

/** Which discount a price got: the retail sale or a partner's group (the better one, never both). */
export type DiscountSource = "sale" | "partner";

/** Who a product is sold to. */
export type ProductAudience = "all" | "retail" | "partners";

/** A product in the panel's list. Money in qəpik. */
export interface Product {
    id: number;
    type: ProductType;
    name: Partial<Record<"az" | "ru", string>>;
    slug: Partial<Record<"az" | "ru", string>>;
    sku: string | null;
    category: { id: number; name: Partial<Record<"az" | "ru", string>> } | null;
    price: number | null;
    quote: Quote;
    sale_percent: number | null;
    sale_starts_on: string | null;
    sale_ends_on: string | null;
    is_active: boolean;
    audience: ProductAudience;
    partner_min_qty: number | null;
    partner_qty_step: number | null;
    is_new: boolean;
    is_bestseller: boolean;
    photo: MediaFile | null;
    photos_count: number;
    urls: Record<"az" | "ru", string>;
    deleted_at: string | null;
    created_at: string;
    updated_at: string;
}

/** A product with everything its edit page needs. */
export interface ProductDetail extends Product {
    category_id: number | null;
    categories: number[];
    tags: number[];
    description: T;
    seo_text: T;
    seo: {
        title: T;
        description: T;
        noindex: boolean;
        canonical_url: string | null;
    };
    photos: MediaFile[];
    attributes: {
        attribute_id: number;
        value_ids: number[];
        number: number | null;
    }[];
    stems_min: number | null;
    stems_max: number | null;
    stems_step: number | null;
    stems_default: number | null;
    stems_presets: number[];
    /** Height in centimetres; `name` is its label by language ("60 sm" / "60 см"). */
    stem_options: {
        id: number;
        height: number;
        name: Partial<Record<"az" | "ru", string>>;
        stem_price: number;
        /** The stock item a stem of this height is taken from. */
        stock_item_id: number | null;
        is_default: boolean;
        is_active: boolean;
    }[];
    /** Palette colours (`flower_color_id`; name and swatch come from it): a flower by the stem has one, a bouquet any. */
    colors: {
        id: number;
        flower_color_id: number;
        name: Partial<Record<"az" | "ru", string>>;
        color: string | null;
        is_active: boolean;
    }[];
    packagings: { id: number; is_default: boolean }[];
    /** The mixed bouquet: the categories its flowers come from (with their subcategories), how many different ones at most. */
    mix_categories: number[];
    mix_kinds_max: number | null;
    /** What one piece takes from the stock. */
    components: StockComponent[];
}

export interface StockComponent {
    stock_item_id: number;
    quantity: number;
}

/** A wrapping constructor bouquets offer. */
export interface Packaging {
    id: number;
    name: Partial<Record<"az" | "ru", string>>;
    price: number;
    stock_item_id: number | null;
    is_active: boolean;
    position: number;
    image: MediaFile | null;
    products_count?: number;
}

/** A story on the site's home page; `cover` is the first slide's photo (tile size). */
/** A text page of the site (delivery, about, policies): `/{locale}/info/{slug}`, linked in the footer. */
export interface SitePage {
    id: number;
    name: Partial<Record<"az" | "ru", string>>;
    slug: Partial<Record<"az" | "ru", string>>;
    /** Markdown per language. */
    body: Partial<Record<"az" | "ru", string>> | null;
    show_delivery: boolean;
    is_active: boolean;
    position: number;
    /** Only on a single page. */
    seo?: Showcase["seo"];
    urls: Record<"az" | "ru", string>;
    updated_at: string;
}

export interface Story {
    id: number;
    title: Partial<Record<"az" | "ru", string>>;
    is_active: boolean;
    starts_on: string | null;
    ends_on: string | null;
    position: number;
    slides_count: number;
    /** The tile's picture: its own (cover_image), else the first slide's photo. */
    cover: string | null;
    cover_image: MediaFile | null;
    slides: StorySlide[];
    updated_at: string;
}

export interface StorySlide {
    id: number;
    title: Partial<Record<"az" | "ru", string>>;
    text: Partial<Record<"az" | "ru", string>>;
    button_text: Partial<Record<"az" | "ru", string>>;
    button_url: string | null;
    background: string;
    position: number;
    photo: MediaFile | null;
}

/** GeoJSON coordinates: [longitude, latitude]. */
export type LngLat = [number, number];

/** An area the shop delivers to, drawn as a circle or a polygon. Money in qəpik. */
export interface DeliveryZone {
    id: number;
    name: Partial<Record<"az" | "ru", string>>;
    description: T;
    color: string;
    shape: "circle" | "polygon";
    center_lat: number | null;
    center_lng: number | null;
    radius_m: number | null;
    polygon: LngLat[] | null;
    geometry: { type: "Polygon"; coordinates: LngLat[][] } | null;
    price: number;
    free_from: number | null;
    min_order: number | null;
    lead_minutes: number;
    is_active: boolean;
    position: number;
}

/** A delivery time window on chosen ISO weekdays (1 = Monday). */
export interface DeliverySlot {
    id: number;
    starts_at: string;
    ends_at: string;
    weekdays: number[];
    price: number;
    capacity: number | null;
    is_active: boolean;
}

export interface DeliveryClosure {
    id: number;
    date: string;
    reason: T;
}

/** A day as the customer sees it: its windows, open or why not. */
export interface DeliveryDay {
    date: string;
    closed: boolean;
    reason: T;
    slots: {
        id: number;
        from: string;
        to: string;
        price: number;
        capacity: number | null;
        booked: number;
        available: boolean;
        reason: "closed" | "too_late" | "full" | null;
    }[];
}

/** A way customers pay, taken by a gateway (cash now, banks later). Secrets never come back: see `secrets_set`. */
export interface PaymentMethod {
    id: number;
    gateway: string;
    gateway_name: string;
    is_online: boolean;
    name: Partial<Record<"az" | "ru", string>>;
    description: Partial<Record<"az" | "ru", string>>;
    is_active: boolean;
    position: number;
    settings: Record<string, string | boolean | null>;
    secrets_set: string[];
}

/** A setting a gateway asks for: a merchant id, a secret key, a test/live switch. */
export interface GatewayField {
    key: string;
    label: string;
    type: "text" | "secret" | "select" | "boolean";
    required: boolean;
    hint: string | null;
    options: { value: string; label: string }[] | null;
}

export interface PaymentGateway {
    code: string;
    name: string;
    is_online: boolean;
    fields: GatewayField[];
}

export type OrderStatus = "new" | "confirmed" | "ready" | "delivered" | "cancelled";
export type OrderSource = "site" | "phone" | "instagram" | "whatsapp" | "shop";
export type PaymentStatus = "pending" | "paid" | "failed" | "cancelled" | "refunded" | "partially_refunded";
type Named = { id: number; name: string };

/** A line of an order as it was ordered: a constructor's choice is spelled out in `details`. */
export interface OrderLine {
    id?: number;
    product_id: number | null;
    type: ProductType;
    name: Partial<Record<"az" | "ru", string>>;
    choice: {
        stems?: number;
        stem_option_id?: number | null;
        /** Old orders only: once a flower by the stem had several colours to choose from. */
        color_id?: number | null;
        packaging_id?: number | null;
        /** The mixed bouquet: each flower, its height and stems. */
        flowers?: MixFlowerChoice[];
    } | null;
    details: {
        stems: number;
        /** The mixed bouquet: what the florist puts together, as it was ordered. */
        flowers?: {
            product_id?: number;
            name: Partial<Record<"az" | "ru", string>>;
            stem_option: Partial<Record<"az" | "ru", string>> | null;
            stems: number;
            stem_price: number;
            sale_percent: number | null;
        }[];
        stem_option: Partial<Record<"az" | "ru", string>> | null;
        color: {
            name: Partial<Record<"az" | "ru", string>>;
            color: string | null;
        } | null;
        packaging: Partial<Record<"az" | "ru", string>> | null;
    } | null;
    photo_url: string | null;
    quantity: number;
    base_price: number;
    sale_percent: number | null;
    discount_source?: DiscountSource | null;
    unit_price: number;
    total: number;
}

export interface Order {
    id: number;
    number: number;
    status: OrderStatus;
    source: OrderSource;
    locale: "az" | "ru";
    /** The customer's page of the order on the site, to send by hand; null for a partner's order. */
    status_url: string | null;
    /** A wholesale order: the partner it is for. */
    partner: Named | null;
    customer: { id: number | null; name: string; phone: string };
    recipient: { name: string | null; phone: string | null };
    fulfilment: "delivery" | "pickup";
    zone: {
        id: number | null;
        name: Partial<Record<"az" | "ru", string>>;
    } | null;
    delivery_date: string;
    slot: { id: number | null; from: string; to: string } | null;
    address: string | null;
    address_note: string | null;
    address_from_recipient: boolean;
    lat: number | null;
    lng: number | null;
    card_text: string | null;
    comment: string | null;
    send_photo: boolean;
    /** The made bouquet's photo (from the florist in Telegram or uploaded here); absent where the list did not load it. */
    bouquet_photo?: MediaFile | null;
    items: OrderLine[];
    items_total: number;
    delivery_price: number;
    slot_price: number;
    discount: number;
    total: number;
    payment_status: PaymentStatus;
    payment_method: {
        id: number;
        name: Partial<Record<"az" | "ru", string>>;
        gateway: string;
    } | null;
    payments?: {
        id: number;
        gateway: string;
        amount: number;
        status: PaymentStatus;
        reference: string | null;
        paid_at: string | null;
        received_by: Named | null;
        created_at: string;
    }[];
    florist: Named | null;
    courier: Named | null;
    staff_note: string | null;
    notify: boolean;
    cancel_reason: string | null;
    late: boolean;
    /** It took flowers off the stock: cancelling asks whether to put them back or write them off. */
    has_stock: boolean;
    status_changed_at: string | null;
    delivered_at: string | null;
    /** A partner's order: to be paid by (set on delivery). */
    due_on: string | null;
    overdue: boolean;
    created_at: string;
}

/** What the order form chooses from. */
export interface OrderOptions {
    zones: {
        id: number;
        name: Partial<Record<"az" | "ru", string>>;
        color: string | null;
        is_active: boolean;
        price: number;
        free_from: number | null;
        min_order: number | null;
    }[];
    day: DeliveryDay;
    payment_methods: {
        id: number;
        name: Partial<Record<"az" | "ru", string>>;
        gateway: string;
        is_active: boolean;
    }[];
    staff: Named[];
}

/** One flower of a mixed bouquet in an order. */
export interface MixFlowerChoice {
    product_id: number;
    stem_option_id: number | null;
    stems: number;
}

/** A flower the mixed bouquet's categories offer (the product form shows them). */
export interface MixFlowerPreview {
    id: number;
    name: Partial<Record<"az" | "ru", string>>;
    sku: string | null;
    photo: string | null;
    /** The cheapest height on sale now. */
    stem_price: number | null;
    sale_percent: number | null;
}

/** A product to add to an order, with a constructor's choices. */
export interface OrderProduct {
    id: number;
    type: ProductType;
    name: Partial<Record<"az" | "ru", string>>;
    sku: string | null;
    photo: string | null;
    /** For a partner's order: its price. */
    price: number;
    audience: ProductAudience;
    partner_min_qty: number | null;
    partner_qty_step: number | null;
    constructor: {
        stems_min: number;
        stems_max: number | null;
        stems_default: number | null;
        stems_presets: number[];
        stem_options: {
            id: number;
            name: Partial<Record<"az" | "ru", string>>;
            stem_price: number;
            is_default: boolean;
            is_active: boolean;
        }[];
        packagings: {
            id: number;
            name: Partial<Record<"az" | "ru", string>>;
            price: number;
            is_default: boolean;
        }[];
    } | null;
    /** The mixed bouquet: its flowers with all their heights (those off marked) and the wrappings. */
    mix: {
        stems_min: number;
        stems_max: number;
        kinds_max: number | null;
        flowers: {
            id: number;
            name: Partial<Record<"az" | "ru", string>>;
            sku: string | null;
            photo: string | null;
            sale_percent: number | null;
            stem_options: { id: number; name: Partial<Record<"az" | "ru", string>>; stem_price: number; is_default: boolean; is_active: boolean }[];
        }[];
        packagings: { id: number; name: Partial<Record<"az" | "ru", string>>; price: number; is_default: boolean }[];
    } | null;
}

export interface OrderQuote {
    /** Null for an order being changed whose lines are kept. */
    lines: OrderLine[] | null;
    items_total: number;
    delivery_price: number;
    slot_price: number;
    discount: number;
    total: number;
    zone: {
        id: number;
        name: Partial<Record<"az" | "ru", string>>;
        free_from: number | null;
        min_order: number | null;
    } | null;
    /** Stock items these lines want more of than is left; the order is taken anyway. */
    shortages: {
        stock_item_id: number;
        name: string;
        unit: StockUnit;
        need: number;
        available: number;
    }[];
    partner: PartnerCredit | null;
}

export interface OrderSummary {
    date: string;
    counts: Record<OrderStatus, number>;
    revenue: number;
    paid: number;
    new_waiting: number;
    late: Order[];
    next: Order[];
}

export type StockKind = "flower" | "greenery" | "packaging" | "goods" | "supply";
export type StockUnit = "stem" | "piece" | "branch" | "sheet" | "meter";
export type StockDocumentType = "receipt" | "write_off" | "count";
export type StockSource = "own" | "purchase";
export type WriteOffReason = "wilted" | "damaged" | "used" | "other";

/** Something counted in the stock, with on hand, reserved by waiting orders, and available (may go below zero). */
export interface StockItem {
    id: number;
    name: string;
    kind: StockKind;
    unit: StockUnit;
    sku: string | null;
    min_quantity: number | null;
    cost: number | null;
    is_active: boolean;
    note: string | null;
    on_hand: number;
    reserved: number;
    available: number;
    low: boolean;
    created_at: string;
}

/** A stock item for pickers. */
export interface StockOption {
    id: number;
    name: string;
    kind: StockKind;
    unit: StockUnit;
    cost: number | null;
    on_hand: number;
    available: number;
    is_active: boolean;
}

export interface StockDocument {
    id: number;
    type: StockDocumentType;
    date: string;
    source: StockSource | null;
    supplier: string | null;
    reason: WriteOffReason | null;
    note: string | null;
    total_cost: number | null;
    user: { id: number; name: string } | null;
    lines_count?: number;
    quantity?: number;
    lines?: {
        id: number;
        stock_item_id: number;
        name: string;
        unit: StockUnit;
        quantity: number;
        expected: number | null;
        difference: number | null;
        cost: number | null;
    }[];
    created_at: string;
}

export interface StockMovement {
    id: number;
    quantity: number;
    balance: number;
    reason: "receipt" | "write_off" | "count" | "order";
    document: {
        id: number;
        type: StockDocumentType;
        reason: WriteOffReason | null;
        supplier: string | null;
    } | null;
    order: { id: number; number: number } | null;
    user: { id: number; name: string } | null;
    created_at: string;
}

export type PartnerType = "shop" | "wholesaler" | "florist" | "hotel" | "events" | "other";
export type PartnerStatus = "pending" | "active" | "blocked";

/** A wholesale client and its owner, who signs in to the partner app by phone and SMS code. */
export type MessageChannel = "sms" | "whatsapp" | "mail";
export type MessageEvent = "order_placed" | "order_confirmed" | "order_ready" | "order_delivered" | "order_cancelled";
export type MessageStatus = "queued" | "sent" | "failed";

export interface MessageTemplate {
    event: MessageEvent;
    channel: MessageChannel;
    locale: "az" | "ru";
    subject: string | null;
    body: string;
    is_active: boolean;
    updated_at: string;
}

export interface MessageSetup {
    events: { code: MessageEvent; enabled: boolean; variables: string[] }[];
    channels: { code: MessageChannel; enabled: boolean; driver: string }[];
    templates: MessageTemplate[];
}

export interface MessageLogEntry {
    id: number;
    event: MessageEvent | null;
    channel: MessageChannel;
    locale: "az" | "ru";
    recipient: string;
    subject: string | null;
    body: string;
    status: MessageStatus;
    error: string | null;
    about: { type: "order"; id: number } | null;
    sent_by: { id: number; name: string | null } | null;
    sent_at: string | null;
    created_at: string;
}

/** A retail customer, known by phone; `stats` comes with lists and the card. */
export interface Customer {
    id: number;
    name: string;
    phone: string;
    email: string | null;
    /** The language messages to them go in; null: Azerbaijani. */
    locale: "az" | "ru" | null;
    note: string | null;
    /** A warning shown when their order is taken. */
    alert: string | null;
    stats: { orders_count: number; spent: number; first_order_on: string | null; last_order_on: string | null } | null;
    created_at: string;
}

/** Who is calling, for the order form (`/orders/customer?phone=`). */
export interface CustomerHint {
    id: number;
    name: string;
    email: string | null;
    alert: string | null;
    note: string | null;
    orders_count: number;
    last_order_on: string | null;
}

export interface Partner {
    id: number;
    name: string;
    voen: string | null;
    type: PartnerType;
    status: PartnerStatus;
    address: string | null;
    note: string | null;
    owner: {
        id: number;
        name: string;
        phone: string;
        role: "owner" | "staff";
        locale: "az" | "ru";
        is_active: boolean;
        last_login_at: string | null;
    } | null;
    users_count?: number;
    price_group: { id: number; name: string; discount_percent: number } | null;
    /** Null: no credit, paid on delivery. */
    credit_limit: number | null;
    payment_days: number;
    balance?: PartnerBalance;
    /** With the card: this month's orders (by delivery day), all orders, the last delivery day. */
    stats?: { month_total: number; orders_count: number; last_order_on: string | null };
    manager: { id: number; name: string } | null;
    approved_at: string | null;
    approved_by?: { id: number; name: string } | null;
    blocked_reason: string | null;
    created_at: string;
}

/** What a partner owes (delivered, unpaid), of it past its day, and awaits for orders to come; qəpik. */
export interface PartnerBalance {
    owed: number;
    overdue: number;
    open: number;
    /** Left of the credit limit; null without credit. */
    available: number | null;
}

/** A wholesale price group: a percent off retail. */
export interface PriceGroup {
    id: number;
    name: string;
    discount_percent: number;
    is_default: boolean;
    note: string | null;
    partners_count: number;
}

/** A partner's account: unpaid orders and the money it brought. */
export interface PartnerAccount {
    orders: {
        id: number;
        number: number;
        status: OrderStatus;
        delivery_date: string;
        total: number;
        unpaid: number;
        due_on: string | null;
        overdue: boolean;
    }[];
    payments: {
        id: number;
        amount: number;
        paid_on: string;
        note: string | null;
        method: {
            id: number;
            name: Partial<Record<"az" | "ru", string>>;
        } | null;
        received_by: Named | null;
        orders: { id: number; number: number | null; amount: number }[];
        created_at: string;
    }[];
}

/** A partner to take a wholesale order for, with its standing as the order would leave it (quote). */
export interface OrderPartner {
    id: number;
    name: string;
    status: PartnerStatus;
    phone: string | null;
    address: string | null;
    discount_percent: number;
    price_group: string | null;
}

export interface PartnerCredit {
    id: number;
    name: string;
    discount_percent: number;
    credit_limit: number | null;
    payment_days: number;
    owed: number;
    overdue: number;
    open: number;
    after: number;
    over_limit: boolean;
}

export interface PartnerDevice {
    id: number;
    name: string;
    person: string | null;
    last_used_at: string | null;
    created_at: string;
    expires_at: string;
}

/** A colour of flowers from the shop's list; `hex` null is a mix. */
export type FlowerColor = {
    id: number;
    code: string;
    name: Partial<Record<"az" | "ru", string>>;
    hex: string | null;
    is_active: boolean;
    position: number;
    products_count?: number;
};

/** A delivery note ready to print (GET /orders/{id}/invoice): every word in its own language. */
export interface Invoice {
    locale: "az" | "ru";
    title: string;
    number: number;
    date: string;
    seller: { name: string | null; voen: string | null; address: string | null; phone: string | null; bank: string | null };
    buyer: { name: string | null; voen: string | null; address: string | null; phone: string | null; person: string | null };
    recipient: { name: string; phone: string | null } | null;
    lines: { n: number; name: string; details: string | null; sku: string | null; quantity: number; unit_price: number; total: number }[];
    items_total: number;
    discount: number;
    delivery: number;
    total: number;
    paid: number;
    due: number;
    due_on: string | null;
    payment_method: string | null;
    labels: Record<string, string>;
}

/** A partner's reconciliation statement for a period (GET /partners/{id}/statement): positive balance — the partner owes. */
export interface Statement {
    locale: "az" | "ru";
    title: string;
    period: string;
    from: string;
    to: string;
    seller: { name: string | null; voen: string | null };
    buyer: { name: string; voen: string | null };
    opening: number;
    rows: { date: string; kind: "order" | "payment"; order_id: number | null; text: string; debit: number; credit: number; balance: number }[];
    debit: number;
    credit: number;
    closing: number;
    result: string;
    labels: Record<string, string>;
}

/** A price changed during the daily check. */
export interface PriceChange {
    kind: "product" | "stem" | "packaging";
    id: number;
    name: Translated;
    old: number;
    new: number;
}

export interface PriceCheck {
    id: number;
    checked_on: string;
    at: string | null;
    user: { id: number; name: string } | null;
    changed: number;
    changes: PriceChange[];
}

/** Every price the shop sets, for the daily check. */
export interface PriceList {
    products: {
        id: number;
        type: ProductType;
        name: Translated;
        sku: string;
        photo: string | null;
        category: { id: number; name: Translated; parent: Translated | null } | null;
        is_active: boolean;
        audience: ProductAudience;
        sale_percent: number | null;
        price: number | null;
        stems: { id: number; name: Translated; price: number; is_active: boolean; is_default: boolean }[] | null;
    }[];
    packagings: { id: number; name: Translated; price: number; is_active: boolean }[];
    today: string;
    last: PriceCheck | null;
}

export interface DayFigures {
    date: string;
    revenue: number;
    orders: number;
}

/** The home page's blocks; each comes only when the role opens its section. */
export interface Dashboard {
    today: string;
    prices?: { checked_today: boolean; last: PriceCheck | null };
    sales?: { days: DayFigures[] };
    ahead?: DayFigures[];
    top?: { product_id: number; name: Translated; photo: string | null; quantity: number; revenue: number }[];
    stock?: { low_count: number; low: { id: number; name: string; unit: StockUnit; available: number; min_quantity: number }[] };
    partners?: { pending: number; owed: number; overdue: number; overdue_count: number };
    customers?: { new_week: number; total: number };
}

/** Reports (`/reports/{report}?from&to`): money in qəpik, days ISO; names as stored translations. */
export type ReportKey = "sales" | "products" | "stock" | "money";

export interface ReportGroup {
    key: string | number | null;
    name: Translated | null;
    orders: number;
    revenue: number;
}

export interface SalesReport {
    summary: {
        orders: number;
        revenue: number;
        average: number;
        items: number;
        delivery: number;
        discount: number;
        delivered: { orders: number; revenue: number };
        cancelled: { orders: number; revenue: number };
    };
    days: { date: string; orders: number; revenue: number; cancelled: number }[];
    kinds: ReportGroup[];
    sources: ReportGroup[];
    payment_methods: ReportGroup[];
    zones: ReportGroup[];
    cancel_reasons: { reason: string; orders: number; revenue: number }[];
}

export interface ProductsReport {
    summary: { products: number; quantity: number; revenue: number; discount: number };
    items: {
        product_id: number | null;
        sku: string | null;
        name: Translated;
        type: ProductType;
        quantity: number;
        orders: number;
        revenue: number;
        discount: number;
        on_sale: number;
    }[];
}

export interface StockReport {
    items: {
        id: number;
        name: string;
        kind: StockKind;
        unit: StockUnit;
        sku: string | null;
        is_active: boolean;
        opening: number;
        receipt: number;
        orders: number;
        write_off: number;
        count: number;
        closing: number;
    }[];
}

export interface MoneyReport {
    summary: { total: number; orders: number; partners: number; count: number };
    days: { date: string; orders: number; partners: number; total: number; count: number }[];
    methods: { id: number | null; name: Translated | null; amount: number; count: number }[];
    people: { id: number | null; name: string | null; amount: number; count: number }[];
}
