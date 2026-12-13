import { ChargeStatus, FeePayer, QuestionType, type Asset, type Currency, type OrString } from '../enums.ts';
import { Address } from './account.ts';
import { ApiResource, bool, date, int, isRecord, map, nullableBool, nullableInt, nullableString, object, objects, records, reference, string, type Attributes } from './api-resource.ts';

/** One entry of a charge's history. */
export interface ChargeTimelineEntry {
    event: string;
    time: Date | null;
}

/** A labelled detail of a charge: an answer to a payment link's question, or one passed when creating the charge. */
export interface CustomFieldAnswer {
    label: string;
    /** Always a string: a ticked checkbox is "yes", a phone number E.164, a country its two-letter code. */
    value: string;
    /** The question's QuestionType value; "text" for a detail passed when creating the charge or kept before types. */
    type: OrString<QuestionType>;
}

/** The quote a charge was first created with, kept once it was quoted again in the other coin that arrived at its address. */
export interface OriginalQuote {
    /** The coin the charge first asked for, such as "TRX". */
    asset: OrString<Asset>;
    /** The amount of that coin it first asked for. */
    assetAmount: string;
    /** Fiat per one unit of that coin, as first locked. */
    exchangeRate: string;
    /** When the charge was quoted again in the coin that arrived. */
    switchedAt: Date | null;
}

/** The processing fee fixed when a charge was quoted. */
export interface ProcessingTerms {
    /** The processing fee, in percent of what the charge takes in, such as "1.75": the processing surcharge included, the network surcharge left out. */
    percent: string;
    /** The most forwarding a managed payment to you may cost, in percent of your share; a payout that would cost more waits. */
    maxForwardingPercent: number;
}

/** A single payment in one coin, with the rate locked and a deposit address of its own. */
export class Charge extends ApiResource {
    /** The charge's public code, also the last segment of its checkout URL. */
    readonly id: string;

    /** One of the ChargeStatus values: pending, underpaid, paid, expired or canceled. */
    readonly status: OrString<ChargeStatus>;

    /** The code of the payment link the charge was made through. */
    readonly paymentLink: string | null;

    /** The title of that payment link, in webhooks alone; null in the API's answers, which only give its code. */
    readonly paymentLinkTitle: string | null;

    /** The code of the invoice the charge pays. */
    readonly invoice: string | null;

    /** The number of that invoice, such as "INV-0042", in webhooks alone; null in the API's answers, which only give its code. */
    readonly invoiceNumber: string | null;

    /** The merchant's description of the charge. */
    readonly description: string | null;

    /** What the customer owes, in fiat: your price, before any processing fee they pay on top (see processingSurcharge). */
    readonly fiatAmount: string;

    /** The fiat currency, such as "USD". */
    readonly fiatCurrency: OrString<Currency>;

    /**
     * The coin and network paid with, such as "BTC" or "USDT". It can change once: TRX and USDT on Tron share deposit addresses,
     * so a charge that closed with only the other coin at its address is quoted again in that coin; see switchedFrom.
     */
    readonly asset: OrString<Asset>;

    /** The exact amount of the coin to send, in the charge's current coin, with the network surcharge and the processing surcharge where the charge has them. */
    readonly assetAmount: string;

    /** What of assetAmount the customer pays on top of the price for the network, which VeliraPay keeps; null for a coin without one. */
    readonly networkSurcharge: string | null;

    /**
     * What of assetAmount the customer pays on top of the price for the processing fee, when processingFeePaidBy is customer, worked out from
     * the rate in processingTerms so that what is left once the fee is taken is the whole price; VeliraPay keeps it. Null while you pay the fee.
     */
    readonly processingSurcharge: string | null;

    /**
     * One of the FeePayer values: who pays the processing fee on this charge, merchant or customer, fixed when the charge was made from the
     * request's choice, or else its payment link's or invoice's, or else the account's. "merchant" in a payload that leaves it out, such as a test delivery's.
     */
    readonly processingFeePaidBy: OrString<FeePayer>;

    /** The processing fee fixed when the charge was quoted; null for older charges and for VeliraPay's own billing. */
    readonly processingTerms: ProcessingTerms | null;

    /**
     * The charge's first quote, once it was quoted again in the other coin that arrived at its address; null for almost every charge.
     * asset, assetAmount, exchangeRate and networkSurcharge then describe the coin that arrived, and fiatAmount is unchanged.
     * A charge switches at most once.
     */
    readonly switchedFrom: OriginalQuote | null;

    /** What has been credited so far, or null before anything arrived. */
    readonly receivedAmount: string | null;

    /** What is still missing. */
    readonly remainingAmount: string;

    /** Whether the customer sent more than the overpayment threshold allows. */
    readonly overpaid: boolean;

    /** How much has been recorded as refunded. */
    readonly refundedAmount: string;

    /** The refunds recorded against the charge; absent from webhooks. */
    readonly refunds: Refund[];

    /** Fiat per one unit of the coin, locked when the charge was created, or when it was quoted again in another coin (see switchedFrom). */
    readonly exchangeRate: string;

    /** The address the customer pays into. */
    readonly depositAddress: string;

    /** The transfers seen into the deposit address. */
    readonly transactions: Transaction[];

    /** The charge's history, oldest first; absent from webhooks and from charges embedded in events. */
    readonly timeline: ChargeTimelineEntry[];

    /** The customer's email address. */
    readonly customerEmail: string | null;

    /** Whether the requested payment email was queued, or null when no outcome was returned. */
    readonly paymentRequestQueued: boolean | null;

    /** The customer's name. */
    readonly customerName: string | null;

    /** Everything known about who pays, including the IP address and browser they paid from. */
    readonly customer: Customer;

    /** Labelled details: the customer's answers to the payment link's questions, or what was passed when creating the charge. */
    readonly customFields: CustomFieldAnswer[];

    /** The merchant's own key-value data. */
    readonly metadata: Record<string, unknown>;

    /** The hosted checkout page to send the customer to; absent from webhooks. */
    readonly checkoutUrl: string | null;

    /** The customer's receipt, once the charge is paid; absent from webhooks. */
    readonly receiptUrl: string | null;

    /** When the locked rate runs out. */
    readonly expiresAt: Date | null;

    /** When the charge was paid. */
    readonly paidAt: Date | null;

    /** When you accepted a short or late payment as paid, which is how the charge became paid; null for a charge the payment itself covered. */
    readonly acceptedAt: Date | null;

    /** When the charge was created. */
    readonly createdAt: Date | null;

    /** The code of the coupon the customer used. */
    readonly coupon: string | null;

    /** What the coupon took off, in fiat; fiatAmount is already the lower price. */
    readonly discountAmount: string | null;

    /** The page the customer is offered a button back to once they have paid; absent from webhooks. */
    readonly successUrl: string | null;

    /** The page the customer can go back to from the checkout without paying; absent from webhooks. */
    readonly cancelUrl: string | null;

    /** What the customer is told once they have paid; absent from webhooks. */
    readonly successMessage: string | null;

    constructor(attributes: Attributes) {
        super(attributes);

        const processingTerms = attributes['processing_terms'];
        const switchedFrom = attributes['switched_from'];

        this.id = string(attributes, 'id', string(attributes, 'code'));
        this.status = string(attributes, 'status');
        this.paymentLink = reference(attributes, 'payment_link');
        this.paymentLinkTitle = nullableString(map(attributes, 'payment_link'), 'title');
        this.invoice = reference(attributes, 'invoice');
        this.invoiceNumber = nullableString(map(attributes, 'invoice'), 'number');
        this.description = nullableString(attributes, 'description');
        this.fiatAmount = string(attributes, 'fiat_amount', '0');
        this.fiatCurrency = string(attributes, 'fiat_currency');
        this.asset = string(attributes, 'asset');
        this.assetAmount = string(attributes, 'asset_amount', '0');
        this.networkSurcharge = nullableString(attributes, 'network_surcharge');
        this.processingSurcharge = nullableString(attributes, 'processing_surcharge');
        this.processingFeePaidBy = string(attributes, 'processing_fee_paid_by', FeePayer.Merchant);
        this.processingTerms = isRecord(processingTerms) ? {
            percent: string(processingTerms, 'percent', '0'),
            maxForwardingPercent: int(processingTerms, 'max_forwarding_percent'),
        } : null;
        this.switchedFrom = isRecord(switchedFrom) ? {
            asset: string(switchedFrom, 'asset'),
            assetAmount: string(switchedFrom, 'asset_amount', '0'),
            exchangeRate: string(switchedFrom, 'exchange_rate', '0'),
            switchedAt: date(switchedFrom, 'switched_at'),
        } : null;
        this.receivedAmount = nullableString(attributes, 'received_amount');
        this.remainingAmount = string(attributes, 'remaining_amount', '0');
        this.overpaid = bool(attributes, 'overpaid');
        this.refundedAmount = string(attributes, 'refunded_amount', '0');
        this.refunds = objects(attributes, 'refunds', (refund) => new Refund(refund));
        this.exchangeRate = string(attributes, 'exchange_rate', '0');
        this.depositAddress = string(attributes, 'deposit_address');
        this.transactions = objects(attributes, 'transactions', (transaction) => new Transaction(transaction));
        this.timeline = records(attributes, 'timeline').map((entry) => ({ event: string(entry, 'event'), time: date(entry, 'time') }));
        this.customerEmail = nullableString(attributes, 'customer_email');
        this.paymentRequestQueued = nullableBool(attributes, 'payment_request_queued');
        this.customerName = nullableString(attributes, 'customer_name');
        this.customer = new Customer({ email: this.customerEmail, name: this.customerName, ...map(attributes, 'customer') });
        this.customFields = records(attributes, 'custom_fields').map((field) => ({ label: string(field, 'label'), value: string(field, 'value'), type: string(field, 'type', QuestionType.Text) }));
        this.metadata = map(attributes, 'metadata');
        this.checkoutUrl = nullableString(attributes, 'checkout_url');
        this.receiptUrl = nullableString(attributes, 'receipt_url');
        this.expiresAt = date(attributes, 'expires_at');
        this.paidAt = date(attributes, 'paid_at');
        this.acceptedAt = date(attributes, 'accepted_at');
        this.createdAt = date(attributes, 'created_at');
        this.coupon = nullableString(attributes, 'coupon');
        this.discountAmount = nullableString(attributes, 'discount_amount');
        this.successUrl = nullableString(attributes, 'success_url');
        this.cancelUrl = nullableString(attributes, 'cancel_url');
        this.successMessage = nullableString(attributes, 'success_message');
    }

    /** Whether the charge is waiting for its payment. */
    isPending(): boolean {
        return this.status === ChargeStatus.Pending;
    }

    /** Whether less than the amount due has arrived. */
    isUnderpaid(): boolean {
        return this.status === ChargeStatus.Underpaid;
    }

    /** Whether the charge is paid: its confirmed payment covered it, or you accepted a short or late payment, which sets acceptedAt. */
    isPaid(): boolean {
        return this.status === ChargeStatus.Paid;
    }

    /** Whether the locked rate ran out before the charge was paid. */
    isExpired(): boolean {
        return this.status === ChargeStatus.Expired;
    }

    /** Whether the charge was canceled. */
    isCanceled(): boolean {
        return this.status === ChargeStatus.Canceled;
    }

    /** Whether the charge can still be paid. */
    isOpen(): boolean {
        return this.isPending() || this.isUnderpaid();
    }
}

/** A charge as the API answers with it, the charges events carry included, which always has its checkout page. Charges in webhooks stay plain charges, without one. */
export type ApiCharge = Charge & { readonly checkoutUrl: string };

/** What is known about the customer paying a charge, including the signals that help spot fraud. */
export class Customer extends ApiResource {
    /** The customer's email address. */
    readonly email: string | null;

    /** The customer's name. */
    readonly name: string | null;

    /** The customer's business name, when they gave one. */
    readonly businessName: string | null;

    /** The customer's tax or VAT number, when they gave one; a European VAT number comes back in capitals with no separators and its country prefix, such as "DE123456789". */
    readonly taxId: string | null;

    /** The customer's billing address, or null when none was given. */
    readonly address: Address | null;

    /** The IP address the customer paid from, recorded by the checkout or passed when the charge was created. */
    readonly ipAddress: string | null;

    /** The country the hosted checkout placed the IP address in, as an ISO 3166 two-letter code, or T1 for Tor; null for a charge created through the API. */
    readonly ipCountry: string | null;

    /** The number of the network (autonomous system) the IP address belongs to, such as 24940. */
    readonly ipAsn: number | null;

    /** Who runs that network, such as an internet provider or a hosting company. */
    readonly ipNetwork: string | null;

    /** The user agent of the browser the customer paid from. */
    readonly userAgent: string | null;

    /** Your own id for the customer. */
    readonly reference: string | null;

    /** The customer's phone number. */
    readonly phone: string | null;

    /** The customer's country, as an ISO 3166 two-letter code. */
    readonly country: string | null;

    /** Anything else you passed about the customer. */
    readonly metadata: Record<string, unknown>;

    constructor(attributes: Attributes) {
        super(attributes);

        this.email = nullableString(attributes, 'email');
        this.name = nullableString(attributes, 'name');
        this.businessName = nullableString(attributes, 'business_name');
        this.taxId = nullableString(attributes, 'tax_id');
        this.address = object(attributes, 'address', (address) => new Address(address));
        this.ipAddress = nullableString(attributes, 'ip_address');
        this.ipCountry = nullableString(attributes, 'ip_country');
        this.ipAsn = nullableInt(attributes, 'ip_asn');
        this.ipNetwork = nullableString(attributes, 'ip_network');
        this.userAgent = nullableString(attributes, 'user_agent');
        this.reference = nullableString(attributes, 'reference');
        this.phone = nullableString(attributes, 'phone');
        this.country = nullableString(attributes, 'country');
        this.metadata = map(attributes, 'metadata');
    }
}

/** A blockchain transfer into a charge's deposit address. */
export class Transaction extends ApiResource {
    /** The transaction id on its chain. */
    readonly txid: string;

    /** The amount received, in the charge's coin. */
    readonly amount: string;

    /** How many confirmations the transaction has. */
    readonly confirmations: number;

    /** How many confirmations the coin needs before the transfer counts. */
    readonly requiredConfirmations: number;

    /** Whether the transfer has been counted towards the charge. */
    readonly credited: boolean;

    /** A link to the transaction on a block explorer. */
    readonly explorerUrl: string | null;

    /** When the transfer was first seen. */
    readonly seenAt: Date | null;

    constructor(attributes: Attributes) {
        super(attributes);

        this.txid = string(attributes, 'txid');
        this.amount = string(attributes, 'amount', '0');
        this.confirmations = int(attributes, 'confirmations');
        this.requiredConfirmations = int(attributes, 'required_confirmations');
        this.credited = bool(attributes, 'credited');
        this.explorerUrl = nullableString(attributes, 'explorer_url');
        this.seenAt = date(attributes, 'seen_at');
    }
}

/** A refund recorded against a charge. The transfer itself is sent by the merchant. */
export class Refund extends ApiResource {
    /** The amount sent back, in the charge's coin. */
    readonly amount: string;

    /** The transaction that carried the refund, when it was recorded. */
    readonly txid: string | null;

    /** Why the refund was made. */
    readonly reason: string | null;

    /** A link to the refund transaction on a block explorer. */
    readonly explorerUrl: string | null;

    /** When the refund was recorded. */
    readonly createdAt: Date | null;

    /** The number of its credit note, such as "CN-0001", counted per account and mode; null in a payload that leaves it out. */
    readonly number: string | null;

    /** What the refund is worth in the charge's fiat currency, at the rate the charge was locked at; null in a payload that leaves it out. */
    readonly fiatAmount: string | null;

    /** The printable credit note, which the customer can open too; null in a payload that leaves it out. */
    readonly creditNoteUrl: string | null;

    /** When the chain showed the transfer landing at the customer's address, or null when the refund was recorded on the merchant's word. */
    readonly confirmedOnChainAt: Date | null;

    constructor(attributes: Attributes) {
        super(attributes);

        this.amount = string(attributes, 'amount', '0');
        this.txid = nullableString(attributes, 'txid');
        this.reason = nullableString(attributes, 'reason');
        this.explorerUrl = nullableString(attributes, 'explorer_url');
        this.createdAt = date(attributes, 'created_at');
        this.number = nullableString(attributes, 'number');
        this.fiatAmount = nullableString(attributes, 'fiat_amount');
        this.creditNoteUrl = nullableString(attributes, 'credit_note_url');
        this.confirmedOnChainAt = date(attributes, 'confirmed_on_chain_at');
    }
}
