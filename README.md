# VeliraPay for Node.js

[![Tests](https://github.com/VeliraPay/velirapay-node/actions/workflows/tests.yml/badge.svg)](https://github.com/VeliraPay/velirapay-node/actions/workflows/tests.yml)
[![Latest version](https://img.shields.io/npm/v/velirapay)](https://www.npmjs.com/package/velirapay)
[![License](https://img.shields.io/github/license/VeliraPay/velirapay-node)](LICENSE)

The official Node.js library for [VeliraPay](https://velirapay.com), the crypto payment processor. It covers the whole v1 API, the coins on offer, charges, payment links, invoices, coupons, payouts and payout addresses, events, webhook endpoints, your account with its overview and activity log, API keys, members and invitations, and paying for Pro, and verifies the webhooks VeliraPay sends you. It is written in TypeScript, ships its type definitions and has no dependencies.

- [Requirements](#requirements)
- [Installation](#installation)
- [Getting started](#getting-started)
- [Which one to use](#which-one-to-use)
- [Supported coins](#supported-coins)
- [Charges](#charges)
- [Short and late payments](#short-and-late-payments)
- [Invoices](#invoices)
- [Payment links](#payment-links)
- [Coupons](#coupons)
- [Payouts](#payouts)
- [Events](#events)
- [Webhooks](#webhooks)
- [Webhook endpoints](#webhook-endpoints)
- [Your account](#your-account)
- [Members and invitations](#members-and-invitations)
- [API keys](#api-keys)
- [Pro](#pro)
- [What the client covers](#what-the-client-covers)
- [Lists and pagination](#lists-and-pagination)
- [Errors](#errors)
- [Retries and idempotency](#retries-and-idempotency)
- [Constants](#constants)
- [Test mode](#test-mode)
- [Configuration](#configuration)
- [Testing your integration](#testing-your-integration)

The full API reference is at [velirapay.com/docs](https://velirapay.com/docs).

## Requirements

Node.js 22 or later. The package works with both `import` and `require`.

## Installation

```bash
npm install velirapay
```

## Getting started

Create an API key in the dashboard under **Developers → API keys**. Keep it on your server: anyone holding it can create charges and read your payments.

To charge a customer, create a charge with what you already know about them, and send them to its checkout page:

```js
import { VeliraPayClient } from 'velirapay';

const velirapay = new VeliraPayClient(process.env.VELIRAPAY_API_KEY);

const charge = await velirapay.charges.create({
    amount: '49.90',
    currency: 'EUR',
    asset: 'BTC',
    customer: { email: 'ada@example.com', name: 'Ada Lovelace' },
    metadata: { order_id: '1042' },
    success_url: 'https://example.com/orders/1042',
}, { idempotencyKey: 'order-1042-attempt-1' });

res.redirect(303, charge.checkoutUrl);
```

They pay there, and VeliraPay tells your server about it with a [webhook](#webhooks). The exchange rate is locked when the charge is created, and the customer has 30 minutes to pay. The idempotency key makes the call safe to retry: use a new one for a new attempt, such as a charge replacing one that expired ([Retries and idempotency](#retries-and-idempotency)).

Request parameters use the API's snake_case names. Returned objects use camelCase properties such as `charge.checkoutUrl`, `charge.assetAmount` and `charge.customer.ipAddress`. A charge the API answers with is an `ApiCharge`, whose `checkoutUrl` is always a string. Charges in webhooks leave it out, so theirs is `string | null`.

Amounts come back as decimal strings. Pass a string such as `'49.90'` to send every digit exactly. The client rounds numbers below `1e12` to 14 significant digits and writes them without exponents, so `0.1 + 0.2` goes out as `'0.3'` and `0.00005` as `'0.00005'`. From `1e12` it keeps the digits needed to represent the number. Use a string for fractional amounts of `1e14` or more and for integers outside JavaScript's safe range.

With CommonJS:

```js
const { VeliraPayClient } = require('velirapay');
```

## Which one to use

| When | Use | |
| --- | --- | --- |
| You are asking one customer for one payment | A [charge](#charges) | The default. It has one checkout page for that one payment, with the rate locked for 30 minutes. |
| The customer should choose the coin, or pays later | An [invoice](#invoices) | It names the customer by name, email or both, has no timer unless you give it one, can be itemised, can be emailed and reminded when it has their email, and lets them pick the coin on its page. |
| Many customers pay through the same public page | A [payment link](#payment-links), created once | A product sold again and again, a tip jar, a link on your site. |

Do not create a new payment link for each customer or each order.

A charge needs its coin up front, because its exchange rate, amount and deposit address depend on it. Ask the customer on your own page, and offer them the coins from [`velirapay.assets.list()`](#supported-coins).

## Supported coins

`assets.list()` gives the coins that can be paid in the key's mode, whether your account takes each, and the lowest price a charge in each can have.

```js
const coins = await velirapay.assets.list({ currency: 'EUR' });

for (const coin of coins) {
    coin.id;               // "USDT": what to pass as asset, and coin.asset() is the Asset value
    coin.name;             // "Tether USD"
    coin.network;          // "Ethereum (ERC-20)", the network the customer has to send it on
    coin.accepted;         // whether your account takes it, which needs a payout address for that network
    coin.minimumAmount;    // "10", in the coin, or null when it has no minimum of its own
    coin.minimumPrice;     // "8.71", the lowest price in EUR right now
    coin.exchangeRate;     // "0.8709"
    coin.confirmationWait; // "about a minute"
    coin.networkSurcharge; // null, or what a charge in it asks on top of the price, in the coin
}

coins.currencies; // ["USD", "EUR", …], the currencies prices can be asked in
```

Without `currency`, prices are in your account's default currency. The list is a single page.

No charge, payment link or invoice asks for less than the lowest price of its currency: 0.50 in USD, EUR, GBP and CHF, 0.70 CAD, 0.80 AUD and 25.00 TRY, below which a payment is mostly network fees. Some coins start higher: USDT and USDC on Ethereum start where the gas of paying one out stays within the limit on network costs, at today's gas price and never above 10 of the token, and Bitcoin, Litecoin, Dogecoin, Bitcoin Cash and Zcash where the payout's own network fee does. `minimumPrice` is the figure to check for each coin. A coin's own minimum is in the coin, so its `minimumPrice` moves a little with the market: leave some room. Below it, `charges.create()` throws a `ValidationError` on `amount` or `asset`.

A coin is only offered while VeliraPay can also pay it out, and a network can be switched off, so `asset` takes any [`Asset`](#constants) value but not every one can be paid in at any given time. `account.acceptedAssets` lists the coins your account takes right now ([Your account](#your-account)). The coins on BNB Chain, Base, Arbitrum One, Polygon and Zcash are offered in live mode only.

## Charges

A charge is how you ask a customer for a payment, in one coin. The exchange rate is locked when it is created, and the customer has 30 minutes to pay.

```js
import { Asset, ChargeStatus } from 'velirapay';

// For an amount you set, with whatever you already know.
const charge = await velirapay.charges.create({
    amount: '150.00',
    currency: 'USD',
    asset: Asset.USDC, // USD Coin on Ethereum
    description: 'Pro plan, 1 year',
    metadata: { order_id: '1042' },
    customer: { email: 'ada@example.com', name: 'Ada Lovelace' },
    custom_fields: [{ label: 'Company', value: 'Analytical Engines' }], // shown with the charge in the dashboard
    success_url: 'https://example.com/orders/1042', // a button back once they have paid
    cancel_url: 'https://example.com/cart',         // a link back from the checkout
    success_message: 'Thank you, your licence is on its way.', // on the page and in the receipt
    // send_email: true, // In test mode, use an account member's email.
});

// For one of your payment links: the currency comes from the link, and so does the price when it is fixed.
const fromLink = await velirapay.charges.create({ payment_link: 'p4n8r2t6y1ua', asset: 'ETH' });

// With one of your coupons: fiatAmount is the lower price, and discountAmount what the coupon took off.
const discounted = await velirapay.charges.create({
    payment_link: 'p4n8r2t6y1ua',
    asset: 'ETH',
    coupon: 'SPRING10',
    customer: { email: 'ada@example.com' }, // required for a once-per-customer coupon
});
discounted.coupon;         // "SPRING10"
discounted.discountAmount; // "15.00"

const retrieved = await velirapay.charges.retrieve('k3v9x2m7q8wz');

retrieved.status;         // "pending", "underpaid", "paid", "expired" or "canceled"
retrieved.isPaid();
retrieved.assetAmount;    // "0.0025", what the customer has to send
retrieved.receivedAmount; // what arrived so far
retrieved.depositAddress;
retrieved.transactions;   // the transfers seen, as Transaction objects
retrieved.metadata;       // { order_id: "1042" }

const paid = await velirapay.charges.list({ status: ChargeStatus.Paid });
const hers = await velirapay.charges.list({ search: 'ada@example.com', created_from: new Date('2026-10-01'), asset: Asset.BTC });

// Optional actions on a pending charge. Use an account member's email in test mode.
// await velirapay.charges.send('k3v9x2m7q8wz');

// Only while the charge is pending and no transfer to it has been seen.
// await velirapay.charges.cancel('k3v9x2m7q8wz');
```

`send()` needs a customer email and only works while the charge is pending, or it throws a `ConflictError`. Creating a charge with `send_email` but no customer email throws a `ValidationError` on `customer_email` and creates nothing. A charge can be emailed once every 10 minutes, and the emails count towards the hourly limit under [Invoices](#invoices). In test mode, charge emails only go to members of your account.

If `paymentRequestQueued` is `false`, the charge was created but the queue rejected the payment email. Share the checkout URL or retry `send()` with the same charge ID. Queue acceptance does not confirm inbox delivery.

`metadata` holds up to 20 keys of at most 40 characters each. Values are strings, numbers, booleans or `null`, and a string is at most 500 characters. Give an ID of more than 15 digits as a string: JavaScript reads a JSON number above `Number.MAX_SAFE_INTEGER` (9007199254740991) rounded, so `9007199254740993` comes back as `9007199254740992` from the API and in a webhook. The signature is checked against the raw body, so it is not affected.

The accounts one person owns can open 300 charges between them in each mode within 30 minutes, through the API, the MCP server and the dashboard together, and 30 until one of them has been paid in live mode. Canceled charges count, paid live ones do not, and the payments customers start on the hosted checkout are not counted. Past that, `create()` throws a `RateLimitError` whose `retryAfter()` says how many seconds to wait.

### Customer details

`charge.customer` holds what is known about who pays, to help you spot fraud before you ship anything. When the customer starts the payment on the hosted checkout, VeliraPay records the IP address and browser they did it from. A charge you create from your server comes from your server rather than the customer, so pass what you know:

```js
const charge = await velirapay.charges.create({
    amount: '150.00',
    currency: 'USD',
    asset: 'BTC',
    customer: {
        email: 'ada@example.com',
        name: 'Ada Lovelace',
        ip_address: req.ip,                // the customer's address, not your server's
        user_agent: req.get('user-agent'),
        reference: 'cus_1042',             // your own id for the customer
        phone: '+44 20 7946 0958',
        country: 'GB',                     // ISO 3166 two-letter code
        metadata: { orders: 7 },           // the same limits as the charge's metadata
    },
});

charge.customer.ipAddress; // "203.0.113.7"
charge.customer.userAgent;
charge.customer.country;   // "GB"
charge.customer.metadata;  // { orders: 7 }
```

Every field is optional, and any other key is refused with a `ValidationError`. The older `customer_email` parameter still works.

To keep a customer's billing details, pass `business_name`, `tax_id` and an `address` with any of `line1`, `line2`, `city`, `postal_code`, `state` and `country`; `country`, an ISO 3166 two-letter code, is required whenever another part of the address is given. They come back as `charge.customer.businessName`, `charge.customer.taxId` and `charge.customer.address` (`null` when none was given, otherwise an `Address` whose parts are `null` when left out). A European VAT number comes back in capitals with no separators and its country prefix, such as `DE123456789`, and `state` is a code such as `TX` where the country's list knows it. A payment link takes `collect_billing_details: true` to ask the customer for them at checkout, and an invoice takes `customer_business_name`, `customer_tax_id`, `customer_address` and `collect_billing_details`, read back as `invoice.customerBusinessName`, `customerTaxId`, `customerAddress` and `collectBillingDetails`.

The customer also comes back with what VeliraPay works out from the IP address, which you cannot send: `ipCountry`, the country the hosted checkout placed it in, as an ISO 3166 two-letter code or `'T1'` for Tor (`null` for a charge created through the API), and `ipAsn` and `ipNetwork`, the number of the network it belongs to and who runs it, such as `24940` and `'Hetzner Online GmbH'`. A customer on a hosting company's network is often a bot or someone hiding behind a server, and a country that differs from the one they gave is worth a second look.

### Network surcharges

Passing a payment on costs the same whatever its size on some networks, so the customer pays that part: a charge in USDT on Tron (`Asset.USDT_TRON`) asks for 2.50 USDT on top of the price. The coin says so before it is chosen, as `coin.networkSurcharge` from `assets.list()`, so tell the customer; the checkout does. A charge counts it in `assetAmount` and gives it again as `charge.networkSurcharge`, which is `null` for every coin without one. VeliraPay keeps it: it is not part of your payout, and a refund can never include it.

### Who pays the processing fee

You pay the processing fee unless you say otherwise: it is taken from what arrives, at the rate in `charge.processingTerms`, and the rest is yours. Pass `processing_fee_paid_by: FeePayer.Customer` (`'customer'`) to `charges.create()`, or set it on a payment link, an invoice or the account's checkout, to have the customer pay it on top of the price instead. The charge then asks for the smallest amount that leaves you the whole price once the fee is taken, counts what that adds in `assetAmount` and gives it again as `charge.processingSurcharge`, and `fiatAmount` stays your price:

```js
import { FeePayer } from 'velirapay';

const charge = await velirapay.charges.create({ amount: '150.00', currency: 'USD', asset: 'BTC', processing_fee_paid_by: FeePayer.Customer });

charge.processingFeePaidBy; // "customer"
charge.processingSurcharge; // what of assetAmount pays the fee, or null while you pay it
charge.fiatAmount;          // "150.00", your price
```

`charge.processingFeePaidBy` is fixed when the charge is made: the request's choice, or else its payment link's or invoice's, or else the account's; it reads `"merchant"` in a payload that leaves it out, such as a test delivery's. `paymentLinks.create()`, `update()` and `invoices.create()` take `processing_fee_paid_by` too, read back as `link.processingFeePaidBy` and `invoice.processingFeePaidBy`, which are `null` while they follow the account's default, `account.checkout.processingFeePaidBy` (`"merchant"` unless changed with `account.update({ checkout: { processing_fee_paid_by: FeePayer.Customer } })`); `null` on `paymentLinks.update()` sets a link back to it. A short payment pays the fee on what actually arrived, so one you accept leaves you less than the price, and the network costs of passing a payment on still come from your share. Like the network surcharge, the processing fee a customer paid is VeliraPay's and a refund can never include it.

### Processing terms

`charge.processingTerms` is the processing fee fixed when the charge was quoted: `percent`, such as `"1.75"`, of what it takes in (the processing surcharge included, the network surcharge left out), and `maxForwardingPercent`, such as `10`, the most passing a managed payment on to you may cost, in percent of your share; a payout that would cost more waits until it costs less. It is `null` for charges quoted before these terms existed and for VeliraPay's own billing.

## Short and late payments

A charge that received less than it asked for is `underpaid`. A transfer that arrives after the charge expired or was canceled, or tops up an underpaid charge after its rate lock ended, is a late payment, announced with the `charge.late_payment` webhook; a top-up is announced once it has confirmed. Neither counts until you accept it, at the old rate, for what arrived:

```js
// Settle an underpaid charge, or a late payment on an expired or canceled one, as paid for what arrived and confirmed.
const accepted = await velirapay.charges.accept('k3v9x2m7q8wz');

// Record a refund you sent the customer from your own wallet, in the charge's coin.
await velirapay.charges.recordRefund('k3v9x2m7q8wz', {
    amount: '0.0005',
    txid: '7d1c5e9a…',
    reason: 'Returned item',
});
```

`accept()` throws a `ConflictError` while a payment to an underpaid charge is still confirming, for a charge that is neither underpaid nor late, when what arrived does not cover the processing fee and leave you a payout, and when the charge changed while it was being accepted. A late payment on top of a charge that is already paid is counted on its own. `recordRefund()` only records what you sent: the transfer itself is yours to make. An underpaid charge or a late payment has to be accepted before it can be refunded, or `recordRefund()` throws a `ValidationError` on `amount` saying so, and neither the network surcharge nor a processing fee the customer paid is ever refundable.

### Paid in the other coin

TRX and USDT on Tron (`Asset.TRX`, `Asset.USDT_TRON`) are paid into the same deposit addresses, and customers mix them up. When a charge closes, expired or canceled, with nothing of its own coin while the other one arrived at its address, VeliraPay quotes it again in the coin that arrived, at the rate of the moment and with that coin's network surcharge. `asset`, `assetAmount`, `exchangeRate` and `networkSurcharge` then describe the new coin, `fiatAmount` stays the same, and `charge.switchedFrom` keeps the first quote:

```js
const charge = await velirapay.charges.retrieve('k3v9x2m7q8wz');
charge.asset;        // "USDT_TRON", the coin that arrived
charge.switchedFrom; // { asset: "TRX", assetAmount: "36.633334", exchangeRate: "0.3", switchedAt: Date }, or null
```

The transfer is then a late payment like any other, announced with `charge.late_payment` for you to accept, after which `charge.paid` follows in the new coin. A charge switches at most once, and `switchedFrom` is `null` for every charge that never did. Read the coin from each charge and each delivery rather than the one you created the charge with.

## Refunds

A refund goes from your own wallet, since a payment forwarded to you cannot be pulled back. `startRefund()` sets its amount aside at once, so neither another refund request nor `recordRefund()` can take it twice, and asks the customer where to send it:

```js
const refundRequest = await velirapay.charges.startRefund('k3v9x2m7q8wz', { amount: '0.0005', reason: 'Returned order' });

refundRequest.status;     // "awaiting_address"
refundRequest.addressUrl; // the page the customer gives the address on, emailed to them when the charge has their email

// Or give the address the customer already gave you, then send the refund and say which transaction carried it.
await velirapay.charges.setRefundAddress('k3v9x2m7q8wz', refundRequest.id, { address: 'bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq' });
await velirapay.charges.markRefundSent('k3v9x2m7q8wz', refundRequest.id, { txid: '7d1c5e9a…' });

const done = await velirapay.charges.retrieveRefundRequest('k3v9x2m7q8wz', refundRequest.id);
done.refund?.creditNoteUrl; // once it is recorded as a refund
```

`startRefund()` also takes the `address` straight away. Once there is an address, send the coins from your own wallet and name the transaction with `markRefundSent()`: VeliraPay watches the address for it and records the refund at the coin's confirmations, which sends `charge.refunded` and emails the customer. Until you name one, a transfer of the charge's coin between 2% under and 10% over the amount is only shown, as `refundRequest.detectedTxid`, since others may pay that address too: pass it to `markRefundSent()` to say it is yours. `refundRequest.status` is one of the `RefundRequestStatus` values: `awaiting_address`, `awaiting_transfer`, `confirming`, `refunded`, `canceled` or `expired`, the first three still setting the amount aside (`isOpen()`). Watching is best effort, and a Monero transfer cannot be seen at all, so `completeRefund()` records the refund on your word, with its `txid` when there is one. `resendRefundLink()` emails the customer the link again, which then works for another two weeks, `cancelRefund()` frees what a refund set aside, and `refundRequests()` lists a charge's refund requests, newest first.

A step the refund request is past, such as giving an address it already has, throws a `ConflictError`, and so does `resendRefundLink()` for a charge without a customer email. A `txid` that already stands for a payment, a payout or another refund throws a `ValidationError` on `txid`, and an amount above what is still refundable one on `amount`. Each of these needs `charges:refund`, reads included, and the six writes are limited to 10 a minute for each key, past which they throw a `RateLimitError`. Every refund, however it was recorded, has a credit note: each `Refund` in `charge.refunds`, and `refundRequest.refund` once there is one, carries its `number` (such as `CN-0001`), its `fiatAmount` at the charge's locked rate, its `creditNoteUrl` and its `confirmedOnChainAt`, which is `null` for a refund recorded on your word.

## Invoices

An invoice is a bill with a hosted page, where the customer pays in the coin of their choice. Use it for a bill to pay later, or when the customer should choose the coin.

```js
const invoice = await velirapay.invoices.create({
    customer_name: 'Grace Hopper',
    customer_email: 'grace@example.com',
    currency: 'USD',
    items: [
        { description: 'Consulting', quantity: '10', unit_amount: '100.00' },
        { description: 'Hosting', quantity: '1', unit_amount: '250.00' },
    ],
    due_at: new Date(Date.now() + 14 * 86_400_000).toISOString().slice(0, 10), // YYYY-MM-DD
    success_url: 'https://example.com/orders/1042',
    // send_email: true, // In test mode, use an account member's email.
});

invoice.number;    // "INV-0042"
invoice.hostedUrl; // the page where the customer pays

// Optional actions on an open invoice. Choose one.
// await velirapay.invoices.send(invoice.id);
// await velirapay.invoices.void(invoice.id);

const overdue = await velirapay.invoices.list({ overdue: true });
const hers = await velirapay.invoices.list({ search: 'grace@example.com' });
```

Pass `amount` instead of `items` to bill a single total. The items may each cost less than the lowest price of the currency, as long as they add up to it.

Each item can carry a `tax_rate` in percent, added on top of its price, and an invoice with items a discount taken off them before tax, either `discount_percent` or `discount_amount`. The total billed is then worked out from them, and `invoice.subtotal`, `discount`, `discountPercent` and `tax`, with each item's `taxRate`, give the breakdown, `null` for an invoice without one:

```js
const taxed = await velirapay.invoices.create({
    customer_email: 'grace@example.com',
    currency: 'EUR',
    items: [{ description: 'Consulting', quantity: '10', unit_amount: '100.00', tax_rate: '20' }],
    discount_percent: '10',
});

taxed.subtotal; // "1000.00"
taxed.discount; // "100.00"
taxed.tax;      // "180.00"
taxed.amount;   // "1080.00", what the customer is charged
```

An invoice names its customer by `customer_name`, `customer_email` or both, and a name alone, such as the buyer's username on your site, is enough. Without either, `create()` throws a `ValidationError` on `customer_name` and creates nothing. `invoice.customerName` is `null` for an invoice given only an email, and `invoice.customerEmail` for one given only a name. To let a buyer choose the coin on VeliraPay's page, create an invoice for each order, addressed to the buyer by their username if you have no email for them, with a thank-you message and a time after which it closes, and send the buyer to its `hostedUrl`:

```js
const order = await velirapay.invoices.create({
    customer_name: 'buyer_1042', // their username on your site
    currency: 'USD',
    items: [{ description: 'Premium, 1 year', quantity: '1', unit_amount: '99.99' }],
    success_url: 'https://example.com/premium/welcome',
    cancel_url: 'https://example.com/premium',
    success_message: 'Payment received. Your Premium is active.',
    expires_at: new Date(Date.now() + 2 * 60 * 60 * 1000), // or a day, as YYYY-MM-DD, which ends at 23:59:59 UTC
});

order.expiresAt;      // a Date, or null for an invoice that stays open until it is paid or voided
order.successMessage; // what the customer is told once they have paid, or null for your account's own message
```

Once `expires_at` has passed, the invoice takes no new payments, though one the customer already started can still be finished in its coin. An invoice still unpaid once nothing is under way is voided on its own, with `invoice.voided`. Fulfil the order on `invoice.paid`, or on `charge.paid`, whose `charge.invoice` names the invoice. Before fulfilling on either, check `acceptedAt` on the charge that paid, `event.charge` or the paid entry of `event.invoice.charges`. When it is set, you accepted a short or late payment as paid, perhaps only to refund it, so hold the order for a person to decide.

An invoice can only be emailed with an address: `create()` with `send_email` but no `customer_email` throws a `ValidationError` on `customer_email` and creates nothing, and so does `send()` for an invoice that has none. `send()` throws a `ConflictError` once the invoice is no longer open or has expired.

VeliraPay can accept an email request while the queue is unavailable and retry it automatically. `invoice.sentAt` stays `null` until the first non-reminder email enters the queue. A reminder also triggers `invoice.sent` but leaves that timestamp unchanged. While a retry is pending, another send returns HTTP 429 with `Retry-After`. Check the invoice's email status in the dashboard before resending.

An invoice can be emailed once every 10 minutes. An account can send 100 emails to its customers an hour, or 10 until one of its owner's accounts has been paid in live mode: invoices, charges emailed to their customers and refund notices together, shared with the other accounts its owner owns. Past either limit, `send()` throws a `RateLimitError` whose `retryAfter()` says how many seconds to wait, and `create()` with `send_email` throws it and creates nothing. In test mode, invoices are only emailed to members of your account: anyone else is refused with a `ValidationError` on `customer_email`, by `send()` as by `create()` with `send_email`.

## Payment links

A payment link is one reusable public checkout page, for a fixed price or one the customer chooses, opened by many customers who each pick their own coin. Create it once and share it. To charge one customer, [create a charge](#charges) instead.

```js
import { Asset, PaymentLinkStatus, PricingType, QuestionType } from 'velirapay';

const link = await velirapay.paymentLinks.create({
    title: 'Pro plan',
    pricing_type: PricingType.Fixed,
    amount: '150.00',
    currency: 'EUR',
    accepted_assets: [Asset.BTC, Asset.ETH, Asset.USDC], // null accepts every coin the account takes
    success_url: 'https://example.com/thanks',
    custom_fields: [
        { label: 'Company' }, // short text, optional
        { label: 'Seats', type: QuestionType.Number, required: true, min: '1', max: '50' },
        { label: 'Billing', type: QuestionType.Select, options: ['Monthly', 'Yearly'] },
    ],
});

link.checkoutUrl; // https://velirapay.com/pay/…

const tipJar = await velirapay.paymentLinks.create({
    title: 'Tip jar',
    pricing_type: PricingType.Open,
    currency: 'USD',
    suggested_amounts: ['5.00', '10.00', '25.00'],
    min_amount: '1.00',
});

await velirapay.paymentLinks.update(link.id, { title: 'Pro plan (yearly)' });
await velirapay.paymentLinks.archive(link.id); // stops taking payments
await velirapay.paymentLinks.restore(link.id);

const existing = await velirapay.paymentLinks.list({ status: PaymentLinkStatus.Active, search: 'Pro plan' });
```

A link asks up to ten questions. Each needs only its `label`; `type` is one of the `QuestionType` values (short or long text, number, email, phone, link, date, dropdown, checkbox or country) and is short text when left out. A question can also have a `placeholder`, a `help` line, a dropdown's `options`, bounds as strings in `min` and `max` (lengths for text, values for a number, `YYYY-MM-DD` for a date) and, for short text, a regular expression in `pattern` that the whole answer has to match, with `pattern_hint` shown when it does not. `link.customFields` reads every setting back (`patternHint` for `pattern_hint`), `null` where a question does not use it. The answers land on the charge as `charge.customFields`, each with its `label`, its `value`, always a string (a ticked checkbox is `'yes'`, a phone number E.164, a country its two-letter code), and the question's `type`.

Updating `custom_fields` replaces the whole list. Omit it to keep the current questions or send `[]` to remove them. You can reuse `link.customFields` directly. The client sends each `patternHint` as `pattern_hint`, and an explicit `pattern_hint: null` clears the hint.

## Coupons

A coupon takes a percentage or a fixed amount off a payment. Customers type its code on the hosted checkout of a payment link, you add it to the link's URL so it is already applied (`https://velirapay.com/pay/p4n8r2t6y1ua?coupon=SPRING10`), or you pass it as `coupon` when you [create a charge](#charges). Invoices do not take coupons.

```js
const coupon = await velirapay.coupons.create({
    code: 'SPRING10',               // 3 to 32 letters, digits, dashes or underscores, stored in capitals
    percent_off: '10',              // or amount_off: '5.00' with a currency
    max_redemptions: 100,           // an open charge holds a use until it is paid, expires or is canceled
    once_per_customer: true,        // the customer's email is then required to use it
    payment_links: ['p4n8r2t6y1ua'], // empty for every link, and charges made without one
    expires_at: new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10), // a bare date ends at 23:59:59 UTC
});

coupon.id;            // "SPRING10": the code is the id, and is matched in any case
coupon.timesRedeemed; // how many paid charges used it

await velirapay.coupons.update('SPRING10', { active: false }); // pause it
await velirapay.coupons.delete('SPRING10'); // charges that used it keep its code and their discount

const found = await velirapay.coupons.list({ search: 'spring' });
```

`currency` is required with `amount_off` or `min_amount`, and the coupon then only works on payments in that currency. A coupon cannot take a payment under the lowest price of its currency. Once a coupon exists, its code, discount, currency and `min_amount` cannot change: `update()` takes `max_redemptions`, `once_per_customer`, `payment_links` (which replaces the whole list), `active` and `expires_at`.

A coupon that cannot be used throws a `ValidationError` on `coupon` from `charges.create()`, saying why: it does not exist in this mode, is paused, has expired, is limited to other links, is for another currency, needs a higher price, would leave nothing to pay or is used up, or it is once per customer and the charge has no customer email or that customer already used it.

## Payouts

Every paid charge has one payout: what came in, what was kept, what you are owed, what actually landed and the transaction that carried it. These only read: payouts go out on their own, and nothing here can raise, redirect or reverse one.

```js
import { Asset, PayoutStatus } from 'velirapay';

const payout = await velirapay.payouts.retrieve('k3v9x2m7q8wz'); // by the charge's id; a NotFoundError until it is paid

payout.status;      // "pending", "sending", "sent", "failed" or "manual"
payout.isSent();    // confirmed: the money is in your wallet
payout.grossAmount; // what the customer paid
payout.feeAmount;   // what was kept
payout.netAmount;   // what you are owed, before the chain's own fee
payout.networkFee;  // what the chain charged
payout.merchantNetworkReserve; // what of your share was set aside for network costs, or null
payout.sentAmount;  // what therefore reached you
payout.payoutTxid;  // the transaction, and payout.explorerUrl its page on a block explorer
payout.lastError;   // why the last try did not work, or why it is held
payout.nextAttemptAt;

const failed = await velirapay.payouts.list({ status: PayoutStatus.Failed });
const tether = await velirapay.payouts.list({ asset: Asset.USDT, search: '0x9a4f' }); // a charge id or a transaction hash

for (const coin of await velirapay.payouts.summary()) {
    coin.asset;             // one row per coin you have been paid in
    coin.paidOutAmount;     // what has reached you
    coin.inFlightAmount;    // what is on its way
    coin.owedAmount;        // what has not left yet
    coin.feeAmount;
    coin.waitingForAddress; // how many payouts wait for you to give an address
}
```

On charges quoted under [processing terms](#processing-terms), your share pays the network costs of passing it on. Where the exact cost is not known when the payout is sent, as for ETH and TRX, and BNB, POL and ETH on Base and Arbitrum One when a payment was not received at a forwarder, an estimate is set aside from your share first, and `payout.merchantNetworkReserve` says what became of it, in the payout's coin:

```js
const payout = await velirapay.payouts.retrieve('k3v9x2m7q8wz');
payout.merchantNetworkReserve;
// {
//     reserved: "0.0004",        // what was set aside from your share
//     payoutCost: "0.00025",     // what forwarding cost, from its receipt; null until it is known
//     sweepBudget: "0.0001",     // set aside for sweeping VeliraPay's fee to its cold wallet afterwards
//     sweepCost: "0.00008",      // what that sweep cost; null until its receipts are known
//     sweepAvailable: "0.00002", // what is left of the sweep budget
//     held: "0.00007",           // what is still held for you, counted conservatively while costs are open
//     residual: "0.00007",       // what was left unused once every cost is known; null until then
// }
```

It is not sent back: VeliraPay keeps it as part of the payout's network cost, as the [settlement terms](https://velirapay.com/docs/settlement) say. `merchantNetworkReserve` is `null` when the payout has no recorded reserve.

### Payout addresses

Payouts go to one address per network family, which the [`AddressNetwork`](#constants) values name: `bitcoin`, `litecoin`, `dogecoin`, `bitcoincash`, `zcash`, `evm` (Ethereum, for ETH, USDT and USDC there), `bsc` (BNB Chain), `base`, `arbitrum`, `polygon`, `tron`, `monero` and `solana`. BNB Chain, Base, Arbitrum One and Polygon each have their own, so nobody is paid on a chain they did not choose.

```js
import { AddressNetwork } from 'velirapay';

for (const address of await velirapay.payoutAddresses.list()) { // needs payout_addresses:read
    address.network; // "bitcoin", "evm", …
    address.name;    // "Bitcoin"
    address.address; // null while there is none: payouts in its coins wait for one
    address.assets;  // the coins on offer on that network
}

await velirapay.payoutAddresses.update(AddressNetwork.Bitcoin, { address: 'bc1q…' });
await velirapay.payoutAddresses.delete(AddressNetwork.Bitcoin);
```

`list()` gives one entry per network with coins on offer in the key's mode. Changing one needs the sensitive `payout_addresses:write` permission and an owner switching on "Let API keys and AI apps change payout addresses" under Payment settings, which `account.apiPayoutAddressChanges` reads; until then `update()` and `delete()` throw a `PermissionError` saying so. Owners and admins are emailed about every change, and once the account has been paid out, payouts to a new address wait 48 hours, until `payoutsHeldUntil`.

## Events

Every change to a charge or an invoice is recorded as an event, such as `charge.paid` or `invoice.viewed`. Webhooks carry the same events.

```js
import { EventType } from 'velirapay';

const forCharge = await velirapay.events.list({ charge: 'k3v9x2m7q8wz' });
const detected = await velirapay.events.list({ type: EventType.ChargePaymentDetected });

const event = await velirapay.events.retrieve('9b1f7a3e-2c4d-4e8f-a6b0-1d2c3e4f5a6b');
event.is(EventType.ChargePaid);
event.details; // what was recorded, such as the amount and txid of a payment or a refund
event.charge;  // the charge as it stood when the event happened, without its timeline
```

## Webhooks

Add an endpoint in the dashboard under **Developers → Webhooks**, or [with the API](#webhook-endpoints), and keep its signing secret (`whsec_…`). Each delivery is a POST with a JSON body and these headers:

| Header | |
| --- | --- |
| `X-VeliraPay-Signature` (`Webhook.SIGNATURE_HEADER`) | `t={timestamp},v1={signature}` |
| `X-VeliraPay-Event` (`Webhook.EVENT_HEADER`) | The event type, such as `charge.paid` |
| `X-VeliraPay-Delivery` (`Webhook.DELIVERY_HEADER`) | The delivery's id |

`Webhook.constructEvent()` checks a delivery's signature and parses it. Pass it the **raw** body: a body parsed and encoded again no longer matches its signature. With Express:

```js
import express from 'express';
import { EventType, InvalidArgumentError, SignatureVerificationError, Webhook } from 'velirapay';

const app = express();

app.post('/webhooks/velirapay', express.raw({ type: 'application/json' }), (req, res) => {
    let event;

    try {
        event = Webhook.constructEvent(req.body, req.get(Webhook.SIGNATURE_HEADER), process.env.VELIRAPAY_WEBHOOK_SECRET);
    } catch (error) {
        if (error instanceof SignatureVerificationError || error instanceof InvalidArgumentError) {
            return res.sendStatus(400);
        }

        throw error;
    }

    // Sent when the endpoint is added or moved: it receives nothing else until it answers.
    if (event.isVerification()) {
        const challenge = event.challengeResponse();
        return challenge === null
            ? res.sendStatus(400)
            : res.type('application/json').send(challenge);
    }

    // A sample from "Send test event", or a test-mode event: acknowledge it, and fulfil nothing for real.
    if (event.test || !event.isLiveMode()) {
        return res.sendStatus(200);
    }

    // The same event can arrive more than once: remember this key, and skip the events you have handled.
    const key = event.eventId ?? event.id;

    if (event.is(EventType.ChargePaid) && event.charge !== null) {
        // A charge made without metadata, such as one from a payment link, has no order_id.
        const orderId = event.charge.metadata['order_id'];

        if (event.charge.acceptedAt !== null) {
            // You accepted a short or late payment as paid, perhaps only to refund it: hold the order for a person to decide.
        } else if (typeof orderId === 'string') {
            // Fulfil the order, once per key.
        }
    }

    return res.status(503).send('Add durable event handling before accepting payments.');
});
```

The receiver answers challenges and skips dashboard samples and test-mode events. It returns 503 for live events until you check the expected charge, amount and currency and safely store the event with its deduplication key; only then replace that response with a 2xx. Before fulfilling, also make sure the charge is the one you saved for the order and that its `acceptedAt` is null. When it is set, you accepted a short or late payment as paid, perhaps only to refund it, so hold the order for a person to decide. A delivery first made before 25 November 2026 may have no such field, which `acceptedAt` reads as null too, so read the charge from the API when `event.createdAt` is earlier than that. Use a separate test-order path when testing your integration.

Where a framework hands you a Fetch API `Request`, as Next.js route handlers do, `await Webhook.constructEventFromRequest(request, secret)` reads the body and the header itself.

Some things to know:

- **Answer the verification challenge.** When an endpoint is added, or its URL changes, VeliraPay sends it a signed `webhook.verification` delivery and sends it nothing else until it answers with HTTP 200 and the challenge, as `event.challengeResponse()` gives it. Endpoint URLs must use `https://`.
- **A second signature for a day after a rotation.** For a day after you rotate the signing secret, the `X-VeliraPay-Signature` header carries a `v1` made with the old secret too, so a receiver that still has the old one keeps working. Rotate more than once in a day and each replaced secret keeps signing until its own day is over. `constructEvent()` accepts a delivery whichever `v1` matches.
- **Signatures expire.** A signature more than 5 minutes from the current time is rejected, which stops an intercepted delivery from being replayed. Change the limit with the `tolerance` argument, in seconds; `0` turns the age check off. A `tolerance` of `null` keeps the 5 minutes, as leaving it out does.
- **Answer quickly.** A delivery counts as delivered when your endpoint answers with a 2xx status within 15 seconds, so queue slow work. Redirects are not followed, so a 3xx counts as a failure: give the endpoint's final URL.
- **VeliraPay makes up to 14 attempts per delivery.** After the first attempt, retries follow in 1 minute, 5 minutes, 30 minutes, 1 hour, 2 hours, 4 hours and 8 hours, then every 10 hours. A test event gets one attempt, even on a paused endpoint.
- **VeliraPay pauses an endpoint after 15 failed deliveries since its last success.** Test failures, skipped deliveries while paused and failures on VeliraPay's side don't count. Owners and admins get failure alerts at most once a day per endpoint and an extra alert when the endpoint is paused. Once you resume it, use `webhookEndpoints.retryDelivery()` to retry a delivery from the 30-day log. Each manual retry starts a new round of attempts with the same delivery ID.
- **Skip duplicates by event.** A retried delivery keeps its id (`event.id`, also the `X-VeliraPay-Delivery` header), but each endpoint gets its own copy of an event under its own id. `event.eventId` is the same on every copy and is the event's id in [`events.retrieve()`](#events), so `event.eventId ?? event.id` is the key to remember.
- **Fulfil once.** A paid invoice sends both `charge.paid`, for the charge that paid it, and `invoice.paid`. Fulfil on one of them. Before fulfilling on either, check `acceptedAt` on the charge that paid, `event.charge` or the paid entry of `event.invoice.charges`. When it is set, you accepted a short or late payment as paid, perhaps only to refund it, so hold the order for a person to decide.
- **Deliveries can arrive out of order.** When the order matters, fetch the current state, such as with `velirapay.charges.retrieve(event.charge.id)` once `event.charge` is not `null`, rather than trusting the payload.
- **Test deliveries.** The dashboard's "Send test event" button and `webhookEndpoints.test()` send a sample `charge.paid` with `event.test` set to `true` and no `eventId`. On a live endpoint, `event.mode` stays `"live"` but `event.isLiveMode()` returns `false` for the sample. Its charge omits fields such as `transactions` and `customer`. The library defaults `processingFeePaidBy` to `"merchant"` and `processingSurcharge` to `null`. Test-mode events go to test-mode endpoints with `event.mode` set to `"test"`.

`charge.payment_detected` arrives as soon as a transfer to a charge is seen, before it is confirmed: tell the customer, but do not fulfil. `charge.late_payment` arrives when a transfer reaches a charge that already expired, was canceled or was paid, or, once it has confirmed, when one tops up an underpaid charge after its rate lock ended. A late payment to an expired, canceled or underpaid charge waits for you to [accept it](#short-and-late-payments). Both events carry that transfer as `event.transaction`; for every other event it is `null`. A charge on Tron can also change coin once, from TRX to USDT or the other way round, when the customer [paid in the other coin](#paid-in-the-other-coin), so read `charge.asset` from each delivery rather than remembering the one the charge was created with.

`payout.sent` arrives when your share of a paid charge has been broadcast, and `payout.confirmed` when the chain has confirmed it. Both carry the charge as `event.charge` and the payout as `event.payout`, the same object `payouts.retrieve()` answers with; for every other event it is `null`. Book the money on `payout.confirmed`: a broadcast payout can still be dropped and go out again, so `payout.sent` can arrive more than once for a charge.

The charge and invoice in a delivery are not quite the ones the API answers with:

- A charge's coin amounts and exchange rate carry all 18 decimal places (`"0.002500000000000000"` rather than `"0.0025"`), `networkSurcharge` and `processingSurcharge` included, and so do those of `charge.switchedFrom`. Compare amounts as numbers, not as strings.
- A charge has no `timeline`, `refunds`, `checkoutUrl`, `receiptUrl`, `successUrl`, `cancelUrl` or `successMessage`. It names its payment link with its title and its invoice with its number: `charge.paymentLink` and `charge.invoice` hold the codes, and `charge.paymentLinkTitle` and `charge.invoiceNumber` the rest, which are `null` on the API's charges.
- An invoice is the one the API answers with. Deliveries made before 2026-11-15 left out its `expiresAt`, `overdue`, `documentUrl`, `successUrl`, `cancelUrl` and `successMessage`, which are then `null`.
- `charge.refunded` carries no refund. Read its amount, txid and reason from the event: `(await velirapay.events.retrieve(eventId)).details`.

Fetch the object when you need what a delivery leaves out.

## Webhook endpoints

List them to see from your code why deliveries are not arriving:

```js
import { WebhookDeliveryStatus } from 'velirapay';

for (const endpoint of await velirapay.webhookEndpoints.list()) {
    endpoint.url;
    endpoint.events;                // the event types it takes
    endpoint.active;
    endpoint.verified;              // it receives nothing until it has answered the challenge
    endpoint.isReceiving();         // both of those
    endpoint.deliveriesCount;       // of the last 30 days
    endpoint.failedDeliveriesCount;
}

for (const failure of await velirapay.webhookEndpoints.deliveries('12', { status: WebhookDeliveryStatus.Failed })) {
    failure.event;          // "charge.paid"
    failure.responseStatus; // what the endpoint last answered
    failure.error;
}
```

Retrieve one delivery to see every attempt to send it, the latest first, and the JSON body it carried:

```js
const delivery = await velirapay.webhookEndpoints.retrieveDelivery('12', '9d2e0b8a-0000-4000-8000-5f3a00000000');

for (const attempt of delivery.attemptLog) {
    attempt.requestHeaders;  // the signatures cut out, the timestamp they signed kept
    attempt.responseStatus;  // null when nothing answered
    attempt.responseHeaders; // a few dozen at most, never cookies
    attempt.responseBody;    // the first 2,000 characters
    attempt.durationMs;
    attempt.error;           // such as a timeout
}

delivery.payload; // the JSON body, or null for a key without events:read
```

Deliveries and their attempts are kept for 30 days.

A key with the sensitive `webhook_endpoints:write` permission ticked can also add and change them. A new endpoint is sent its verification challenge at once, and the answer that adds it, or rotates its secret, is the only one that carries the signing secret:

```js
import { EventType } from 'velirapay';

const endpoint = await velirapay.webhookEndpoints.create({
    url: 'https://example.com/webhooks/velirapay',
    events: [EventType.ChargePaid, EventType.InvoicePaid],
});

endpoint.secret;            // "whsec_…": store it now, it is never shown again
endpoint.verificationError; // null once the endpoint answered the challenge

await velirapay.webhookEndpoints.update(endpoint.id, { active: false });
await velirapay.webhookEndpoints.verify(endpoint.id); // send the challenge again
await velirapay.webhookEndpoints.test(endpoint.id);   // a sample charge.paid, marked test

const rotated = await velirapay.webhookEndpoints.rotateSecret(endpoint.id);
rotated.secret;                  // the new one
rotated.previousSecretExpiresAt; // until when the old one signs too

await velirapay.webhookEndpoints.retryDelivery(endpoint.id, '9d2e0b8a-0000-4000-8000-5f3a00000000');
await velirapay.webhookEndpoints.delete(endpoint.id);
```

An account can have 10 endpoints in each mode, at most 3 of them on one host; one more throws a `ValidationError` on `url`. Adding an endpoint, giving one a new `url`, `verify()`, `test()` and `retryDelivery()` each send the endpoint a request, so they share two limits. Each key gets 10 requests a minute. The account gets 30 a minute across all keys, dashboard users and AI apps in both modes combined. The API returns 429 at either limit. A short wait is [retried](#retries-and-idempotency) for you, and a longer one throws a `RateLimitError` whose `retryAfter()` says how many seconds to wait.

**When the answer that carries a secret is lost.** The API never keeps the answers of `create()` and `rotateSecret()`, since they carry a secret it shows once. If one is lost on the way, a repeat with the same idempotency key, which is what the library's own [retry](#retries-and-idempotency) sends, throws a `ConflictError` whose `wasReplayed()` is `true`: the endpoint was added, or its secret rotated, but the secret cannot be shown again.

- After `create()`, find the endpoint with `list()` and call `rotateSecret()`, since nothing relies on its first secret yet, or `delete()` it and add it again.
- After `rotateSecret()`, rotate again with a fresh idempotency key to get a secret you can read. The one your receiver holds keeps signing until its own day is over, counted from the lost rotation, so deploy the new one within that time. `previousSecretExpiresAt` then says when the lost one stops.

## Your account

```js
const account = await velirapay.account.retrieve();

account.displayName;
account.supportEmail;
account.supportPhone;            // shown to customers next to the support email
account.logoDarkUrl;             // the logo for a dark background, or null
account.termsUrl;
account.refundPolicyUrl;
account.acceptedAssets;          // ["BTC", "ETH", …], the coins it takes right now, in the key's mode
account.mode;                    // "live" or "test"
account.type;                    // "personal" or "organization"
account.checkout;                // appearance, processingFeePaidBy, coinOrder, defaultCoin, successUrl, cancelUrl, successMessage, hidePoweredBy
account.invoices;                // numberPrefix, footer, showBusinessDetails
account.checkoutLocale;          // the checkout's fallback language, or null for English
account.invoiceReminders;
account.apiPayoutAddressChanges; // whether an owner lets API keys change payout addresses

const { business } = account;    // as entered under Business details in the dashboard's settings
business.type;                   // a BusinessType value, such as BusinessType.Company
business.legalName;
business.registrationNumber;
business.taxId;
business.address.line1;          // also line2, city, postalCode, state and country (ISO 3166 two-letter code)
business.industry;               // an Industry value, such as Industry.Software
business.productDescription;
business.monthlyVolume;          // a MonthlyVolume value, such as MonthlyVolume.Under50k ("10k_50k")
business.phone;                  // in international format
```

Every business field is `null` until it is filled in. `type`, `industry` and `monthlyVolume` are also `null` for a value the API adds after this version of the library; `business.get('industry')` still returns it as sent. The business details are only sent to a key with the sensitive `account:write` permission, which full access does not include. For any other key every business field is `null`, and so is `account.get('business')`.

The plan is on the account too: `account.plan` (`"free"` or `"pro"`), `account.feePercent`, the share of each payment kept as the fee, and `account.proEndsAt`, with `account.isPro()`.

A key with the sensitive `account:write` or `payment_settings:write` permission can change the account, under the API's snake_case names, with `null` to clear a field. `account.checkout`, `account.invoices` and `account.business` are read in camelCase, and the API ignores names it does not know, so write `success_message` rather than passing `successMessage` back:

```js
import { CheckoutAppearance, CheckoutLocale } from 'velirapay';

await velirapay.account.update({ display_name: 'Acme', checkout: { appearance: CheckoutAppearance.Dark } });
await velirapay.account.updatePaymentSettings({ underpayment_tolerance: '2', checkout_locale: CheckoutLocale.French, invoice_reminders: true });
```

### Overview

The dashboard's figures for the last 30 days, today included, and what needs a person now. It needs `overview:read`.

```js
const overview = await velirapay.overview.retrieve();

overview.period;                // { from, to }, as Dates at midnight UTC
overview.volume;                // "1250.00", in overview.currency
overview.volumeChangePercent;   // against the 30 days before; null when nothing was paid then
overview.sentVolume;            // what the payouts confirmed in the period came to
overview.paidCharges;
overview.conversionRatePercent; // the share of paid, expired and canceled charges that were paid; null when none
overview.funnel;                // { started, paid, waiting, abandoned, incomplete, assets }: how attempts to pay ended
overview.attention;             // { underpaidCharges, latePayments, payoutsWaitingForAddress, failingWebhookEndpoints }
overview.assets;                // [{ asset, paidCharges, sharePercent }], each coin's share of the paid charges
overview.topPaymentLinks;       // [{ id, title, paidCharges }]
overview.setup;                 // { payoutAddress, paymentLink, paidCharge, webhookEndpoint, publicProfile }

for (const day of overview.daily) {
    day.date;        // a Date, at midnight UTC
    day.volume;      // what was paid that day, in overview.currency
    day.sentVolume;
    day.paidCharges;
}

for (const short of overview.attention.underpaidCharges) {
    short.id;             // the charge, to accept or chase
    short.amount;         // what it asked for, in its coin
    short.receivedAmount; // what arrived
}
```

### Activity

```js
import { ActivityAction } from 'velirapay';

for await (const entry of velirapay.activity.iterator({ action: 'sensitive' })) { // needs activity:read
    entry.action;    // "api_key.created", one of the ActivityAction values
    entry.actor;     // a member's name, or 'API key "Shop server"'
    entry.ipAddress;
}

const rotations = await velirapay.activity.list({ action: ActivityAction.WebhookSecretRotated, from: '2026-11-01' });
```

The log holds the key's mode and what belongs to none, such as sign-ins, whose `mode` is `null`; `network: 'live'` or `'test'` leaves those out. `action: 'sensitive'` narrows it to what touches money or access.

## Members and invitations

```js
import { MemberRole } from 'velirapay';

for (const member of await velirapay.members.list()) { // needs members:read
    member.name;
    member.role; // "owner", "admin", "finance", "support" or "viewer"
}

await velirapay.invitations.create({ email: 'grace@example.com', role: MemberRole.Admin }); // needs members:write
await velirapay.members.update('3', { role: MemberRole.Finance });
await velirapay.members.remove('3'); // also revokes the API keys that act for them, switches off their webhook endpoints and withdraws their invitations
```

Owners and admins run everything. Finance creates charges, invoices, payment links and coupons, accepts short and late payments, records refunds and sees payouts; support looks up charges and customers, emails payment pages and invoices again and cancels charges; a viewer sees payments and payouts and changes nothing.

`members:read` and `members:write` are sensitive. The role that counts is that of the member the key acts for, whoever made it or last gave it a sensitive permission: an owner's or an admin's key invites people and cancels invitations, and only an owner's key changes a role or removes a member. Owners are never changed or removed this way and nobody is made one, so `MemberRole.Owner` only appears in answers: invitations and role changes take an `AssignableMemberRole`. A `ConflictError` whose `wasReplayed()` is `true` from `update()` means the role was changed: see [API keys](#api-keys).

Taking an admin's role away gives every webhook endpoint of the account, in live and test mode, a new signing secret, and removing an admin does so for every endpoint they did not set up. The old secrets keep signing for a day, and the owners and admins are emailed which endpoints got a new one, which the answer does not say: give each receiver its new secret, from the dashboard, within that day.

## API keys

```js
import { ApiKeyPermission } from 'velirapay';

const apiKey = await velirapay.apiKeys.create({
    name: 'Shop server',
    permissions: [ApiKeyPermission.ChargesRead, ApiKeyPermission.ChargesWrite], // leave out for full access
    allowed_ips: ['203.0.113.7'],                                               // leave out for anywhere
});

apiKey.key; // "vp_live_…", shown this once: store it now

await velirapay.apiKeys.update(apiKey.id, { name: 'Shop server (old)' });
await velirapay.apiKeys.revoke(apiKey.id);
```

A key is made in the mode of the key that makes it. An account can have 10 keys in each mode, and a key can be tied to up to 20 addresses or ranges. `api_keys:read` and `api_keys:write` are sensitive, and a key can make or change no key with a permission or an address it does not have itself, nor touch a key that reaches further.

**When the answer that carries the key is lost.** The API never keeps the answer of `create()`, since it carries the key. If it is lost on the way, a repeat with the same idempotency key, which is what the library's own [retry](#retries-and-idempotency) sends, throws a `ConflictError` whose `wasReplayed()` is `true`: the key was made, but cannot be shown again. Find it with `list()` by its `name` and `createdAt`, `revoke()` it, and create another with a fresh idempotency key.

**When the answer to a change is lost.** The answers of `apiKeys.update()` and `members.update()` are not kept either, since who may make the change is decided on every request, so a repeat with the same idempotency key throws a `ConflictError` whose `wasReplayed()` is `true` there too. Unlike after `create()`, nothing is lost: the change was made, so read the key or the member again with `list()`, and do not revoke the key or repeat the change. `apiKeys.revoke()` and `members.remove()` take such an answer as done and return normally.

## Pro

Pro keeps a lower processing fee of your payments than Free, such as 0.25% against 1.75%; `account.feePercent` gives your plan's, and `charge.processingTerms.percent` the one fixed on each charge. A key with `billing:write`, which full access includes, can start paying for a month of it in crypto, with a live key:

```js
const payment = await velirapay.billing.startProPayment({ asset: 'BTC' });

payment.checkoutUrl; // where to pay the month
payment.price;       // in payment.currency
payment.assetAmount; // what to send, in the coin
payment.started;     // false when it answers with a payment already waiting: in that coin, or in its own once something was sent to it
```

## What the client covers

| Property | Methods |
| --- | --- |
| `charges` | `create`, `retrieve`, `list`, `iterator`, `send`, `cancel`, `accept`, `recordRefund`, `simulate`, `refundRequests`, `retrieveRefundRequest`, `startRefund`, `setRefundAddress`, `markRefundSent`, `completeRefund`, `resendRefundLink`, `cancelRefund` |
| `invoices` | `create`, `retrieve`, `list`, `iterator`, `send`, `void` |
| `paymentLinks` | `create`, `retrieve`, `update`, `list`, `iterator`, `archive`, `restore` |
| `coupons` | `create`, `retrieve`, `update`, `list`, `iterator`, `delete` |
| `assets` | `list` |
| `payouts` | `retrieve` (by the charge's id), `list`, `iterator`, `summary` |
| `payoutAddresses` | `list`, `update`, `delete` |
| `events` | `retrieve`, `list`, `iterator` |
| `webhookEndpoints` | `create`, `retrieve`, `update`, `delete`, `list`, `iterator`, `verify`, `test`, `rotateSecret`, `deliveries`, `retrieveDelivery`, `retryDelivery` |
| `account` | `retrieve`, `update`, `updatePaymentSettings` |
| `overview` | `retrieve` |
| `activity` | `list`, `iterator` |
| `apiKeys` | `create`, `update`, `revoke`, `list`, `iterator` |
| `members` | `update`, `remove`, `list`, `iterator` |
| `invitations` | `create`, `cancel`, `list`, `iterator` |
| `billing` | `startProPayment` |

Each takes the parameters the [API reference](https://velirapay.com/docs) gives, typed, and answers with an object such as a `Charge`. `get('field')` reads an attribute this version of the library does not know yet, and `JSON.stringify()` gives the object as the API sent it. Objects have helpers such as `charge.isPaid()`.

Most endpoints need a permission, which a key with full access has, except the sensitive ones: `activity:read`, `account:write`, `payment_settings:write`, `payout_addresses:write`, `webhook_endpoints:write`, `api_keys:read`, `api_keys:write`, `members:read` and `members:write`. Only a key made with them ticked has those, and only while the member it acts for, whoever made it or last gave it a sensitive permission, is still an owner or admin. A key without the permission an endpoint needs gets a `PermissionError` naming it.

For an endpoint the library has no method for yet, send the request yourself: `await velirapay.request('GET', '/v1/charges', { per_page: 5 })` answers with the response, whose `json()` decodes it. Its parameters are sent as they are.

## Lists and pagination

`list()` methods answer with one page, newest first (members oldest first). Pass `page` and `per_page` (up to 100, 25 by default):

```js
const page = await velirapay.charges.list({ status: 'paid', per_page: 100 });

for (const charge of page) {
    // …
}

page.total;
page.hasMore();
const next = await page.nextPage(); // null on the last page
```

`iterator()` walks every page, fetching each one as it is reached. When objects leave the list meanwhile, as when you archive the active payment links it gives you, those after them move onto a page already read and are passed over, so collect the list before changing what it filters by:

```js
for await (const charge of velirapay.charges.iterator({ status: 'paid' })) {
    // …
}
```

Every page also has `meta`, what the answer said about the list as the API sent it, and `mode` for the lists whose answer says it: the coins on offer and the activity log. `assets.list()` answers with a single page holding every coin, an `AssetPage` whose `currencies` are the currencies prices can be asked in.

`payoutAddresses.list()` and `payouts.summary()` answer with plain arrays. The mode they are in is `velirapay.mode()`, and whether an owner lets API keys change payout addresses is `account.apiPayoutAddressChanges`. `velirapay.lastResponse()?.json()` gives the whole answer to the latest request, its `meta` included, but with requests running side by side it is whichever finished last.

## Errors

A failed request throws an error carrying the API's message. They are exported, and all extend `VeliraPayError`:

| Error | When |
| --- | --- |
| `AuthenticationError` | The API key is missing, wrong or revoked (401). |
| `PermissionError` | The API key may not do this (403): a restricted key without the permission the endpoint needs, such as `charges:write`, or a key used from an IP address it does not allow. The message names which. An owner or admin can change the key's permissions and addresses in the dashboard; the key itself stays the same. |
| `NotFoundError` | The object does not exist, or belongs to the other mode (404). |
| `ConflictError` | The object cannot make that change (409), such as canceling a charge once a transfer to it has been seen, accepting one that is neither underpaid nor late, sending or voiding an invoice that is no longer open, sending one that has expired, or voiding one with an underpaid charge or a transfer still confirming. Also when an idempotency key was used for a different request, or is held by a request still being processed, which is [retried](#retries-and-idempotency) for you. `wasReplayed()` is `true` when the key belongs to a request that succeeded but whose answer is never kept: one that carried a new API key or signing secret, which cannot be shown again, or one that changed an API key or a member, which was made. Its `idempotencyKey` is the key the request was sent with. |
| `ValidationError` | The request has invalid fields (422). `errors()` lists them by field, and `firstError('amount')` gives the first message for one. |
| `RateLimitError` | Too many requests (429), including a charge or invoice emailed again within 10 minutes, the hourly limit on emails to customers and the limit on new charges. `retryAfter()` says how many seconds to wait. |
| `ServerError` | VeliraPay had a problem (5xx), such as no exchange rate being available to create a charge with (503). |
| `InvalidRequestError` | Any other 4xx, such as an `Idempotency-Key` longer than 255 bytes (400). |
| `UnexpectedResponseError` | A 2xx response the library cannot read. The write may have succeeded. If you retry it, reuse the error’s `idempotencyKey` when present. |
| `ConnectionError` | The API could not be reached, after any retries. Its `cause` is the error the `fetch` threw, and its `idempotencyKey` the key a write was sent with, the one the library made up included, or `null` for a read. |
| `SignatureVerificationError` | A webhook's signature is missing, does not match, or is too old. |
| `InvalidArgumentError` | The library was given something it cannot use, such as an API key that does not start with `vp_live_` or `vp_test_`, or an amount that is not a finite number. |

Every error from an API answer extends `ApiError`, with `status`, `body` (the decoded response), `header(name)` and `retryAfter()`, which gives the `Retry-After` in seconds, or `null` when the answer had none.

```js
import { ApiError, ValidationError } from 'velirapay';

try {
    await velirapay.charges.create({ amount: '0', currency: 'EUR', asset: 'BTC' });
} catch (error) {
    if (error instanceof ValidationError) {
        error.errors(); // { amount: ['…'] }
        error.firstError('amount');
    } else if (error instanceof ApiError) {
        error.status;
        error.message;
        error.body;
    }
}
```

## Retries and idempotency

Requests that fail with a network error, a rate limit (429) or an outage (502, 503, 504, and Cloudflare's 520 to 524) are tried again up to twice, waiting a little longer each time, or as long as the API's `Retry-After` header asks. A 500 is retried for reads only, since a write may have been carried out. A 409 that carries a `Retry-After` is the API still working on an earlier request with the same idempotency key: it is waited out and tried again, and the retry gets that request's answer once it is done. A `Retry-After` longer than `maxRetryAfter` (10 seconds unless [configured](#configuration) otherwise) is not waited out: the error is thrown straight away, and its `retryAfter()` says how long to wait.

Each key can make 120 requests a minute. The limit across keys on the same IPv4 address or IPv6 /64 is 600 requests a minute.

While retries are on, each write carries an `Idempotency-Key` header, so the API carries out a retried request once. The library makes up a key per call; pass your own to make a call safe to repeat across processes, such as after a crash:

```js
const charge = await velirapay.charges.create({ amount: '49.90', currency: 'EUR', asset: 'BTC' }, { idempotencyKey: 'order-1042-attempt-1' });

velirapay.lastResponse()?.wasReplayed(); // true when the API answered from an earlier request
```

`ServerError` and `RateLimitError` both carry the request’s `idempotencyKey`. If a write times out and its retry hits a rate limit, the original write may have succeeded. Wait for `retryAfter()` seconds when given, then retry the same request with that key.

When a write still gets no answer after the retries, it may have been carried out all the same, so the `ConnectionError`'s `idempotencyKey` holds the key it was sent with, the one the library made up included: repeating the call with `{ idempotencyKey: error.idempotencyKey }` is safe, and gets the first request's answer if it succeeded.

What the API does with a key:

- Successful (2xx) answers are replayed for 24 hours to requests repeating the key. A request the API refused (4xx), or that failed before anything was saved, stores nothing, so repeating it runs it again. One that failed on the API's side after something was saved, or whose answer never came back, keeps its key: a repeat is answered with a conflict (409) that is not a replay, so read the object and send the request under a new key.
- Reuse a key only to retry the same request. A new attempt needs a new key: a charge replacing one that expired, under the key of the first, would get the expired charge back for a day. Hence keys such as `order-1042-attempt-1`, not the bare order number.
- An answer that carries a new API key or webhook signing secret is never stored. Repeating the key of `apiKeys.create()`, `webhookEndpoints.create()` or `rotateSecret()`, as the library's own retry does after a lost answer, throws a `ConflictError` whose `wasReplayed()` is `true`, which means the first request succeeded: see [webhook endpoints](#webhook-endpoints) and [API keys](#api-keys) for how to recover. A repeat of a successful change to a member or an API key is answered the same way, since who may make it is decided on every request; these are the only conflicts that are replays. `apiKeys.revoke()` and `members.remove()` take such a replay as the success it reports and return normally, while `update()` on either still throws it: the change was made, so read the key or the member again with `list()` rather than revoking the key or repeating the change. A conflict whose body carries `code: "idempotency_outcome_unknown"` is neither a replay nor a request still in progress: the first request may or may not have been carried out, so read the object before sending the request under a new key.
- Reusing a key with a different serialized JSON body or query string throws a `ConflictError`. Keep the body bytes unchanged, including property order and whitespace, even when the decoded values would be the same.
- A request holds its key for up to three minutes while it is being processed. Another one with the same key gets a 409 with `Retry-After: 1` in that time, which the library waits out and retries.
- A key covers one account, one mode, one HTTP method and one path, and every API key of that account and mode shares it, so two servers with different API keys still create one charge for one idempotency key. The API accepts at most 255 bytes; use printable ASCII for compatibility. Blank values or ones that cannot be sent as an HTTP header throw `InvalidArgumentError` before a request is sent.

## Constants

The values the API uses are in exported constants, each a frozen object with a type of the same name, such as `ChargeStatus.Paid` and `Asset.USDT`. Methods take them or plain strings, and fields that hold one are typed with it, as a string that may also be a value the API adds later.

| Constant | Values |
| --- | --- |
| `Asset` | Every coin the API knows, on its network, such as `BTC`, `USDT` (on Ethereum), `USDT_TRON` and `USDC_BASE` |
| `ChargeStatus` | `pending`, `underpaid`, `paid`, `expired`, `canceled` |
| `InvoiceStatus` | `open`, `paid`, `void` |
| `RefundRequestStatus` | `awaiting_address`, `awaiting_transfer`, `confirming`, `refunded`, `canceled`, `expired` |
| `PaymentLinkStatus` | `active`, `archived` |
| `PricingType` | `fixed`, `open` |
| `PayoutStatus` | `pending`, `sending`, `sent`, `failed`, `manual` |
| `EventType` | Every event webhooks and the events API carry, such as `charge.paid` |
| `Mode` | `live`, `test` |
| `Currency` | `USD`, `EUR`, `GBP`, `CAD`, `AUD`, `CHF`, `TRY` |
| `AddressNetwork` | The networks [payout addresses](#payout-addresses) are for, such as `bitcoin` and `evm` |
| `ApiKeyPermission` | Every permission an [API key](#api-keys) can have, such as `charges:read` |
| `MemberRole` | `owner`, `admin`, `finance`, `support`, `viewer`; `AssignableMemberRole` is the type of every one but `owner` |
| `ActivityAction` | Every action the [activity log](#activity) records, such as `api_key.created` |
| `WebhookDeliveryStatus` | `pending`, `succeeded`, `failed` |
| `AccountType` | `personal`, `organization` |
| `PlanName` | `free`, `pro` |
| `CheckoutAppearance` | `auto`, `light`, `dark` |
| `FeePayer` | `merchant`, `customer`: who pays the [processing fee](#who-pays-the-processing-fee) |
| `CheckoutLocale` | `en`, `fr`, `de`, `es`, `tr`, `pt`, `ru`, `ar` |
| `BusinessType`, `Industry`, `MonthlyVolume` | The [business details](#your-account) of an account |

## Test mode

Keys starting with `vp_test_` work in test mode: charges are paid with test coins on each chain's test network, and nothing touches real funds. Test and live objects are fully separate: a live key cannot see test charges, and each mode has its own webhook endpoints. Invoices and charge emails only go to members of your account.

```js
velirapay.isTestMode(); // read from the key's prefix

// Pay a test charge without any coins: it becomes paid, and the webhooks and emails go out as for a real payment.
// On a test charge that expired or was canceled, the payment arrives late and waits for charges.accept(). An amount with more decimal places than the coin has is refused.
await velirapay.charges.simulate('k3v9x2m7q8wz');
await velirapay.charges.simulate('k3v9x2m7q8wz', { amount: '0.001' }); // less than is due, to try an underpayment
```

BNB Chain, Base, Arbitrum One, Polygon and Zcash have no test mode, so their coins can only be used with a live key.

Every key starts with `vp_live_` or `vp_test_`, and the client throws an `InvalidArgumentError` for any other, which the API would refuse.

## Configuration

```js
import { VeliraPayClient } from 'velirapay';

const velirapay = new VeliraPayClient(process.env.VELIRAPAY_API_KEY, {
    baseUrl: 'https://api.velirapay.com', // another API address, such as a staging one
    maxRetries: 2,                        // 0 turns retries off
    maxRetryAfter: 10,                    // the longest Retry-After, in seconds, waited out before trying again
    timeout: 30,                          // seconds an attempt may take
    appInfo: 'MyShop/2.1',                // added to the User-Agent
    fetch: globalThis.fetch,
});
```

`fetch` takes any implementation of the Fetch API, such as one that goes through a proxy or one that answers your tests. A network failure it reports, such as node-fetch's `FetchError`, is retried like one from the built-in `fetch`; any other error it throws passes straight through.

## Testing your integration

Sign a payload yourself to test your webhook handler: `Webhook.signatureHeader()` gives the header VeliraPay would send. Run the handler with the secret you sign with, here `VELIRAPAY_WEBHOOK_SECRET=whsec_test`. The [handler above](#webhooks) acknowledges test-mode events without fulfilling them, so this sample says `mode: 'live'` to reach your fulfilment; it goes no further than your own server.

```js
import { Webhook } from 'velirapay';

const payload = JSON.stringify({
    id: 'a5f4b1c2-0000-4000-8000-000000000000',
    event: 'charge.paid',
    mode: 'live',
    created_at: new Date().toISOString(),
    data: { charge: { code: 'k3v9x2m7q8wz', status: 'paid', metadata: { order_id: '1042' } } },
});

await fetch('http://localhost:3000/webhooks/velirapay', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', [Webhook.SIGNATURE_HEADER]: Webhook.signatureHeader(payload, 'whsec_test') },
    body: payload,
});
```

To test code that calls the API, give the client a `fetch` that answers it, or use a test-mode key:

```js
import { VeliraPayClient } from 'velirapay';

const velirapay = new VeliraPayClient('vp_test_example', {
    fetch: async () => Response.json({ data: { id: 'k3v9x2m7q8wz', status: 'paid', checkout_url: 'https://velirapay.com/c/k3v9x2m7q8wz' } }),
});

const charge = await velirapay.charges.retrieve('k3v9x2m7q8wz');
charge.isPaid(); // true
```

## Development

```bash
npm install
npm run check   # types, the build and the tests
```

## License

MIT. See [LICENSE](LICENSE).
