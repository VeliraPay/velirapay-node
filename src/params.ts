import type {
    ActivityAction,
    ApiKeyPermission,
    Asset,
    AssignableMemberRole,
    BusinessType,
    ChargeStatus,
    CheckoutAppearance,
    CheckoutLocale,
    Currency,
    EventType,
    FeePayer,
    Industry,
    InvoiceStatus,
    Mode,
    MonthlyVolume,
    OrString,
    PaymentLinkStatus,
    PayoutStatus,
    PricingType,
    QuestionType,
    WebhookDeliveryStatus,
} from './enums.ts';

/** An amount of money or of a coin. Pass a string such as "49.90" to keep every decimal. Numbers below 1e12 are rounded to 14 significant digits. */
export type Amount = string | number;

/** Your own key-value data: up to 20 keys of at most 40 characters, each a string of at most 500 characters, a number, a boolean or null. */
export type Metadata = Record<string, string | number | boolean | null>;

/** Options for a request that changes something. */
export interface RequestOptions {
    /**
     * Up to 255 bytes and not blank, preferably printable ASCII, such as "order-1042-attempt-1". For 24 hours, a repeat with the same key gets the first successful response
     * instead of being carried out again. Reuse a key only to retry the same request: a new attempt, such as a charge replacing one
     * that expired, needs a new key, or it gets the old charge back, and different serialized body bytes under the same key throw a ConflictError.
     * The answers that carry a new API key or webhook signing secret are the exception: they are never kept, so a repeat of
     * apiKeys.create(), webhookEndpoints.create() or rotateSecret() throws a ConflictError whose wasReplayed() is true, meaning the
     * first one succeeded. A change to an API key or a member is never kept either, since who may make it is decided on every request:
     * a repeat of apiKeys.update() or members.update() throws the same, meaning the change was made, while apiKeys.revoke() and
     * members.remove() return normally.
     */
    idempotencyKey?: string | null;
}

/** Which page of a list to fetch. */
export interface PageParams {
    /** The page, from 1. */
    page?: number;
    /** How many objects a page holds, up to 100; 25 when left out. */
    per_page?: number;
}

/** A billing address. Every key is optional, but country is required whenever another one is given. */
export interface AddressParams {
    line1?: string | null;
    line2?: string | null;
    city?: string | null;
    postal_code?: string | null;
    /** A state, county or region; where the country's list knows it, a code such as "TX". */
    state?: string | null;
    /** An ISO 3166 two-letter code. */
    country?: string | null;
}

/** What you know about the customer paying a charge. */
export interface CustomerParams {
    email?: string | null;
    name?: string | null;
    business_name?: string | null;
    /** A tax or VAT number; a European VAT number is kept in capitals with no separators, such as "DE123456789". */
    tax_id?: string | null;
    /** The customer's billing address. */
    address?: AddressParams | null;
    /** The customer's own IP address, not your server's. */
    ip_address?: string | null;
    user_agent?: string | null;
    /** Your own id for the customer. */
    reference?: string | null;
    phone?: string | null;
    /** An ISO 3166 two-letter code. */
    country?: string | null;
    metadata?: Metadata | null;
}

export interface ChargeCreateParams {
    asset: OrString<Asset>;
    /** Required unless a payment link with a fixed price is given. */
    amount?: Amount;
    /** Required unless a payment link is given. */
    currency?: OrString<Currency>;
    /** A payment link's id: the currency comes from the link, and so does the price when it is fixed. */
    payment_link?: string | null;
    customer?: CustomerParams | null;
    customer_email?: string | null;
    coupon?: string | null;
    description?: string | null;
    metadata?: Metadata | null;
    /** Up to ten labelled details shown with the charge, each value up to 2,000 characters. */
    custom_fields?: { label: string; value: string }[] | null;
    success_url?: string | null;
    cancel_url?: string | null;
    success_message?: string | null;
    /**
     * Who pays the processing fee: customer adds it on top of the price, and the charge says how much as processingSurcharge.
     * Left out or null, the payment link's choice or else the account's default (checkout.processing_fee_paid_by) applies.
     */
    processing_fee_paid_by?: OrString<FeePayer> | null;
    /** Email the customer the payment page straight away. */
    send_email?: boolean;
}

export interface ChargeListParams extends PageParams {
    status?: OrString<ChargeStatus>;
    asset?: OrString<Asset>;
    payment_link?: string;
    /** Part of a charge's code, customer email, customer name or description, or exactly its deposit address, a transaction hash, its payout hash or the customer's IP address. */
    search?: string;
    created_from?: string | Date;
    created_to?: string | Date;
}

export interface RefundParams {
    /** In the charge's coin. */
    amount: Amount;
    txid?: string | null;
    reason?: string | null;
}

export interface SimulateParams {
    /** In the charge's coin; the whole amount due when left out. */
    amount?: Amount | null;
}

export interface RefundRequestCreateParams {
    /** In the charge's coin, at most what is still refundable: what was counted towards the charge, less its network surcharge and any processing fee the customer paid, earlier refunds and what other open refund requests set aside. */
    amount: Amount;
    reason?: string | null;
    /** Where the refund goes, when the customer already gave you an address on the charge's network; left out, the customer is asked for one. */
    address?: string | null;
}

export interface RefundAddressParams {
    /** The address the customer gave you, on the charge's network and mode. */
    address: string;
}

export interface RefundSentParams {
    /** The hash of the transaction you sent the refund in. */
    txid: string;
}

export interface RefundCompleteParams {
    /** The hash of the transaction that carried the refund, when there is one. */
    txid?: string | null;
}

export interface InvoiceItemParams {
    description: string;
    quantity: Amount;
    unit_amount: Amount;
    /** Tax on the line, in percent from 0 to 100 with at most 2 decimals, added on top of its price after any discount. */
    tax_rate?: Amount | null;
}

export interface InvoiceCreateParams {
    /** Who is billed, such as the buyer's username on your site; required without customer_email, and the two may be given together. */
    customer_name?: string | null;
    /** Where the invoice and the receipt are emailed; required with send_email, and an invoice without one cannot be sent or reminded. */
    customer_email?: string | null;
    customer_business_name?: string | null;
    /** A tax or VAT number; a European VAT number is kept in capitals with no separators, such as "DE123456789". */
    customer_tax_id?: string | null;
    /** The customer's billing address; country is required whenever another key is given. */
    customer_address?: AddressParams | null;
    /** Ask the customer for their billing details on the invoice's page. */
    collect_billing_details?: boolean;
    /** Who pays the processing fee once the customer picks a coin: customer adds it on top of the total. Null follows the account's default (checkout.processing_fee_paid_by) as it is when the customer pays. */
    processing_fee_paid_by?: OrString<FeePayer> | null;
    currency: OrString<Currency>;
    /** A single total, instead of items. */
    amount?: Amount;
    items?: InvoiceItemParams[];
    /** A percentage taken off the items before tax, above 0 and below 100; only with items, and not with discount_amount. */
    discount_percent?: Amount | null;
    /** A fixed amount taken off the items before tax, in the invoice's currency and less than they come to; only with items, and not with discount_percent. */
    discount_amount?: Amount | null;
    memo?: string | null;
    /** The day it is due, as YYYY-MM-DD. */
    due_at?: string | null;
    /** When it stops taking new payments, in the future: a bare date ends at 23:59:59 UTC, and a timestamp is read in the offset it names. */
    expires_at?: string | Date | null;
    /** A public https:// address the customer is offered a button back to once they have paid. */
    success_url?: string | null;
    /** A public https:// address the customer can go back to from the invoice without paying. */
    cancel_url?: string | null;
    /** What the customer is told once they have paid, up to 1,000 characters; the account's own message when left out. */
    success_message?: string | null;
    send_email?: boolean;
}

export interface InvoiceListParams extends PageParams {
    status?: OrString<InvoiceStatus>;
    search?: string;
    overdue?: boolean;
}

/** A question a payment link's checkout asks. Only label is needed: a question without a type is short text, and every setting it leaves out is empty. */
export interface CheckoutQuestionParams {
    label: string;
    type?: OrString<QuestionType>;
    required?: boolean;
    /** A hint shown in the empty field, for text, textarea, number, email and url. */
    placeholder?: string | null;
    /** A line shown under the field. */
    help?: string | null;
    /** The choices of a select question, in order. */
    options?: string[] | null;
    /** A string: for text and textarea the fewest characters, for number the lowest value, for date the earliest as YYYY-MM-DD. */
    min?: string | null;
    /** A string: for text and textarea the most characters, for number the highest value, for date the latest as YYYY-MM-DD. */
    max?: string | null;
    /** For text: a regular expression the whole answer has to match. */
    pattern?: string | null;
    /** The message shown when an answer does not match the pattern. */
    pattern_hint?: string | null;
}

export interface PaymentLinkCreateParams {
    title: string;
    pricing_type: OrString<PricingType>;
    currency: OrString<Currency>;
    /** The price of a fixed-price link. */
    amount?: Amount | null;
    description?: string | null;
    suggested_amounts?: Amount[] | null;
    min_amount?: Amount | null;
    max_amount?: Amount | null;
    /** Null accepts every coin the account takes. */
    accepted_assets?: OrString<Asset>[] | null;
    success_url?: string | null;
    cancel_url?: string | null;
    collect_name?: boolean;
    require_email?: boolean;
    /** Ask the customer for a business name, a tax or VAT number and a billing address at checkout. */
    collect_billing_details?: boolean;
    /** Who pays the processing fee on the link's payments: customer adds it on top of the price at checkout. Null follows the account's default (checkout.processing_fee_paid_by) as it is when each customer pays; on update, null sets the link back to it. */
    processing_fee_paid_by?: OrString<FeePayer> | null;
    success_message?: string | null;
    /** Up to ten questions; on update, they replace every question the link asks. */
    custom_fields?: CheckoutQuestionParams[];
    expires_at?: string | Date | null;
    max_payments?: number | null;
}

export type PaymentLinkUpdateParams = Partial<PaymentLinkCreateParams>;

export interface PaymentLinkListParams extends PageParams {
    status?: OrString<PaymentLinkStatus>;
    /** true for only the links taking payments (active, not past expires_at and short of max_payments in paid charges), false for only those that cannot: archived, past expires_at or at max_payments. */
    accepting_payments?: boolean;
    search?: string;
}

export interface CouponCreateParams {
    /** 3 to 32 letters, digits, dashes or underscores, stored in capitals. */
    code: string;
    percent_off?: Amount | null;
    /** Needs a currency. */
    amount_off?: Amount | null;
    currency?: OrString<Currency> | null;
    /** Needs a currency. */
    min_amount?: Amount | null;
    max_redemptions?: number | null;
    once_per_customer?: boolean;
    /** Payment link ids; empty for every link, and charges made without one. */
    payment_links?: string[] | null;
    active?: boolean;
    /** A bare date ends at 23:59:59 UTC. */
    expires_at?: string | Date | null;
}

export interface CouponUpdateParams {
    max_redemptions?: number | null;
    once_per_customer?: boolean;
    /** Replaces the whole list. */
    payment_links?: string[] | null;
    active?: boolean;
    expires_at?: string | Date | null;
}

export interface CouponListParams extends PageParams {
    search?: string;
}

export interface PayoutListParams extends PageParams {
    status?: OrString<PayoutStatus>;
    asset?: OrString<Asset>;
    /** A charge id or a transaction hash. */
    search?: string;
}

export interface EventListParams extends PageParams {
    type?: OrString<EventType>;
    /** A charge's id. */
    charge?: string;
    /** An invoice's id. */
    invoice?: string;
}

export interface WebhookEndpointCreateParams {
    /** A public https:// URL. */
    url: string;
    events: OrString<EventType>[];
    description?: string | null;
    active?: boolean;
}

export type WebhookEndpointUpdateParams = Partial<WebhookEndpointCreateParams>;

export interface WebhookDeliveryListParams extends PageParams {
    status?: OrString<WebhookDeliveryStatus>;
    event?: OrString<EventType>;
}

export interface ApiKeyCreateParams {
    name: string;
    /** Leave out, or null, for full access. */
    permissions?: OrString<ApiKeyPermission>[] | null;
    /** IPv4 or IPv6 addresses or ranges; leave out, or null, for anywhere. */
    allowed_ips?: string[] | null;
}

export type ApiKeyUpdateParams = Partial<ApiKeyCreateParams>;

export interface MemberUpdateParams {
    role: OrString<AssignableMemberRole>;
}

export interface InvitationCreateParams {
    email: string;
    role: OrString<AssignableMemberRole>;
}

export interface ActivityListParams extends PageParams {
    /** An action, or "sensitive" for those that touch money or access. */
    action?: OrString<ActivityAction | 'sensitive'>;
    person?: string;
    /** A subject or the start of an IP address. */
    q?: string;
    /** YYYY-MM-DD. */
    from?: string;
    /** YYYY-MM-DD. */
    to?: string;
    /** The key's own mode, to leave out what belongs to none. */
    network?: OrString<Mode>;
}

export interface AssetListParams {
    /** The currency of the prices; the account's default when left out. */
    currency?: OrString<Currency>;
}

export interface PayoutAddressUpdateParams {
    address: string;
}

export interface ProPaymentParams {
    asset: OrString<Asset>;
}

export interface AccountUpdateParams {
    name?: string;
    display_name?: string | null;
    website_url?: string | null;
    support_email?: string | null;
    support_phone?: string | null;
    terms_url?: string | null;
    refund_policy_url?: string | null;
    brand_color?: string | null;
    checkout?: {
        appearance?: OrString<CheckoutAppearance>;
        /** Who pays the processing fee when a charge, payment link or invoice does not say; it always has a value, so null is refused. */
        processing_fee_paid_by?: OrString<FeePayer>;
        coin_order?: OrString<Asset>[];
        default_coin?: OrString<Asset> | null;
        success_url?: string | null;
        cancel_url?: string | null;
        success_message?: string | null;
        hide_powered_by?: boolean;
    };
    invoices?: {
        number_prefix?: string | null;
        footer?: string | null;
        show_business_details?: boolean;
    };
    business?: {
        type?: OrString<BusinessType> | null;
        legal_name?: string | null;
        registration_number?: string | null;
        tax_id?: string | null;
        address?: {
            line1?: string | null;
            line2?: string | null;
            city?: string | null;
            postal_code?: string | null;
            state?: string | null;
            country?: string | null;
        };
        industry?: OrString<Industry> | null;
        product_description?: string | null;
        monthly_volume?: OrString<MonthlyVolume> | null;
        phone?: string | null;
    };
}

export interface PaymentSettingsUpdateParams {
    default_currency?: OrString<Currency>;
    underpayment_tolerance?: Amount;
    overpayment_threshold?: Amount;
    checkout_locale?: OrString<CheckoutLocale> | null;
    invoice_reminders?: boolean;
}
