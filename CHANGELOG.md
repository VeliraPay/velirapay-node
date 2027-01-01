# Changelog

All notable changes to this library are documented here. It follows [Semantic Versioning](https://semver.org).

## 0.2.19 - 2027-01-01

- Fixed: an id that holds a slash is refused before anything is sent. The API reads an escaped slash as a plain one, so `charges.cancel('{charge}/refund-requests/{id}')` canceled the charge's refund request instead of a charge.
- Fixed: an API key with spaces or a line break around it, as one read from a file or a mounted secret has, is used without them. The client refused it before.
- The README and doc comments say that rotating a webhook secret again after a lost answer is safe: the secret your receiver holds keeps signing until its own day is over, counted from the lost rotation. They said it stopped at once.
- The README and doc comments say that taking an admin's role away, or removing an admin, gives the account's webhook endpoints a new signing secret, in live and test mode, the old one signing for a day: give each receiver its new secret within that day.
- The README says that the account is changed under the API's snake_case names, where it said in the shape it is read in, which is camelCase. The API ignores a name it does not know, so a `successMessage` passed back changed nothing.

## 0.2.18 - 2026-12-23

- Fixed: a webhook signing secret with spaces or a line break around it, as one read from a file or a mounted secret has, is used without them. Every genuine delivery was refused before, which after a rotation went unnoticed until the endpoint was switched off.
- Fixed: `activity.list()` and `iterator()` throw an `InvalidArgumentError` for a `from` or `to` that is not a real day written as `YYYY-MM-DD`, such as `new Date().toISOString()`. The API ignores such a value, so the whole log was listed as if it had been filtered.
- Fixed: `idempotencyKey` takes null too, so repeating a write with `{ idempotencyKey: error.idempotencyKey }`, as the README says, compiles in strict TypeScript.
- The README says that `iterator()` passes over objects when others leave the list it walks meanwhile: collect the list first.

## 0.2.17 - 2026-12-21

- Added: `RateLimitError` and `ServerError` carry the request's `idempotencyKey`, as `ConflictError` and `ConnectionError` already did, and so does `UnexpectedResponseError`, since a 2xx answer the library could not read may stand for a write that was carried out. A write that timed out and whose retry was refused for its rate, failed on VeliraPay's side or could not be read can be repeated safely with that key, after `retryAfter()` seconds when given.
- Added: `paymentLinks.create()` and `update()` take the questions of a link read back from the API (`link.customFields`) as they are, sending each `patternHint` as `pattern_hint`.
- Fixed: every attempt of a request sends the same bytes, its body and query written once before the first attempt. A list in a query is written with its indexes (`assets[0]=BTC`), as the PHP library writes it, and a number that is not finite is refused with an `InvalidArgumentError` before anything is sent.
- Fixed: `Retry-After` is read only as a number of seconds or an HTTP date in GMT, and a date that does not exist is ignored. Dates the API sends are read only when they are ISO 8601 and the day exists, and as null otherwise; a date and time without an offset is read in UTC.
- Fixed: a list item that is not an object, or an answer whose object is empty, throws an `UnexpectedResponseError` rather than being left out. `page.nextPage()` returns null when the API answers with a page that does not move past the current one.
- Fixed: a resource keeps its own copy of what the API sent, so changing what `get()` or `toJSON()` returns, or the object it was built from, no longer changes the resource.
- Fixed: a number of `1e12` or more is sent with every digit it takes to read back as the same number, so its cents are kept.
- Changed: `event.isLiveMode()` is false for the sample the dashboard's "Send test event" button and `webhookEndpoints.test()` send, even to a live endpoint, whose `mode` stays `live`.
- Doc comments and the README follow the API: `charges.send()` and `invoices.send()` answer 409 once a payment is detected on any quote of the invoice, partial and late transfers included, and an invoice's `charges` lists every quote, the same coin possibly more than once.

## 0.2.16 - 2026-12-13

- Added: `charge.paymentRequestQueued` says how the payment email of a charge created with `send_email` went: `true` once the queue has it, `false` when the charge was created but the queue would not take the email, so share the checkout URL or call `charges.send()` with the same id, and `null` when the API gives no outcome, as for a charge created without `send_email`. Queue acceptance does not confirm delivery to the inbox.
- Fixed: a raw `request()` whose path already carries a query string keeps it, its parameters added after the ones in the path, where they used to follow a second `?`. A list's later pages are asked for with the filters as they were when the first page was fetched, whatever the caller did to the object it passed since.
- Doc comments and the README follow the API. `invoices.send()` asks for the email, which VeliraPay tries again when the queue cannot take it: `sentAt` stays `null` until the first email enters the queue, and another send answers 429 with `Retry-After` while a retry is pending. The README also says how webhook deliveries are retried, that an endpoint is paused after 15 failed deliveries since its last success, and that requests sent to an endpoint are limited to 10 a minute per key and 30 a minute per account.

## 0.2.15 - 2026-12-09

- Added: `ActivityAction.RefundHashReleased` (`refund.hash_released`), logged when a refund request lets go of the transaction hash it was given because that hash came to stand for a payment, a payout or another refund of the account, so the refund waits for its transfer again.
- Doc comments and the README say what a replayed conflict from `apiKeys.update()` and `members.update()` means: the API keeps no answer to either, since who may make the change is decided on every request, so a retry after a lost answer throws a `ConflictError` whose `wasReplayed()` is true. The change was made then, so read the key or the member again with `list()` rather than revoking the key or repeating the change. `ConflictError`, `wasReplayed()` and the `idempotencyKey` request option say so too. Nothing changes at runtime.

## 0.2.14 - 2026-12-08

- Added: ZEC (Zcash, transparent addresses, live mode only) and the zcash payout-address network. `Asset.ZEC` is Zcash on its transparent addresses, with 8 decimals and the network name `Zcash`, and `AddressNetwork.Zcash` (`zcash`) takes a transparent payout address, `t1…` or `t3…`, or the `tex1…` an exchange gives (ZIP 320); the API refuses shielded and unified addresses (`z…`, `u1…`). Like BNB Chain, Base, Arbitrum One and Polygon, Zcash has no test mode, so ZEC can only be used with a live key. Nothing else changes.

## 0.2.13 - 2026-12-08

- Who pays the processing fee, typed by the new `FeePayer` constants (`merchant`, `customer`). `charges.create()`, `paymentLinks.create()` and `update()` and `invoices.create()` take `processing_fee_paid_by`, and `account.update()` takes it under `checkout`: `customer` has the customer pay VeliraPay's processing fee on top of the price, which leaves you the whole price before network costs, while `merchant`, the default, takes it out of what you are paid, as before. A charge left without one takes its payment link's or invoice's, or else the account's. On a charge, a payment link or an invoice `null` means the same as leaving it out, and on `paymentLinks.update()` it sets the link back to the account's default; the account's own always has a value, so it takes no `null`.
- `charge.processingFeePaidBy`, a `FeePayer` value fixed when the charge was made, and `charge.processingSurcharge`, what of `assetAmount` the customer pays on top of the price for the fee when they pay it, worked out from the rate in `processingTerms` so that what is left once the fee is taken is the whole price, and `null` while you pay it. `fiatAmount` stays your price. Both are read the same in the API's answers, the charges events carry and webhooks, where `processingSurcharge` carries all 18 decimal places as `networkSurcharge` does; a payload that leaves them out, such as the dashboard's test delivery, reads as `'merchant'` and `null`.
- `link.processingFeePaidBy` and `invoice.processingFeePaidBy`, in the API's answers and in `invoice.*` webhooks: a `FeePayer` value, or `null` while they follow the account's default as it is when the customer pays. `account.checkout.processingFeePaidBy` is that default, `'merchant'` unless changed.
- Refunds stop at the price: like the network surcharge, a processing fee the customer paid is never refundable, so `recordRefund()` and `startRefund()` throw a `ValidationError` on `amount` for more than what went towards the price.
- `Charge`, `Invoice`, `PaymentLink` and `AccountCheckout` have new properties, so code building one itself needs them. Everything else is unchanged.
- `paymentLinks.list()` takes `accepting_payments`: `true` for only the links a customer can pay on right now, `false` for only those that cannot (archived, past `expires_at` or at `max_payments`).
- `overview.activePaymentLinks` now counts only the links a customer can pay on right now, as its doc comment already said: the API counted every link with the status active.
- `events.list()` and `events.retrieve()` give an event's charge or invoice as it stood when the event happened, as its webhook did, for events recorded once the API keeps snapshots; older events, and the rare one whose snapshot could not be written, still give it as it is now. Nothing changes in the library.
- The API refuses an `expires_at` (coupons, payment links, invoices) that is not written as ISO 8601, such as `05/12/2027`, which it read as 12 May 2027, and a `created_from` or `created_to` such as `2026-12-5`. Dates the library writes from a date object were ISO 8601 already, so only a date passed as such a string is affected.
- `charges.simulate()` on a test charge that expired or was canceled records a late payment, announced with `charge.late_payment` and held for `charges.accept()`, and an amount with more decimal places than the coin has is refused with a validation error.
- `charges.create()` with a `coupon` that cannot be used for the payment is refused with the reason: no coupon has that code in the mode, it is switched off, or it would take the payment under the lowest price, where the API said only that the code was not valid. A customer at checkout still hears only that. On a payment link with `max_payments`, a charge awaiting payment, or underpaid and waiting for you, holds one of its places, so a new charge is refused with a validation error on `payment_link` while every place is paid or held, until a held charge expires or is canceled.
- `ActivityAction.AccountingConnected` and `ActivityAction.AccountingDisconnected` (`accounting.connected` and `accounting.disconnected`) are removed, as the API removed them with its Xero and QuickBooks connections. The API no longer records them, and `activity.list()` filtered by either listed every entry rather than none.
- Doc comments: `billing.startProPayment()` replaces a Pro payment waiting in another coin only while nothing was sent to it; once something was, it answers with that payment in its own coin, so read `asset` and `assetAmount` from the answer. Nothing changes at runtime.

## 0.2.12 - 2026-12-02

- Doc comments: `PlanName` and `account.isPro()` no longer say Pro keeps no fee, since it keeps a lower processing fee, which `account.feePercent` gives; `apiKey.createdBy` names the member the key acts for, whoever made it or last gave it a sensitive permission; `members.remove()` also switches off the member's webhook endpoints and withdraws their invitations; `invitations.create()` invites in the name of the member the key acts for; and `invoices.void()` throws a `ConflictError` for an invoice with an underpaid charge or a transfer still confirming. Nothing changes at runtime.
- An `idempotencyKey` of `null`, from plain JavaScript, counts as none, as `undefined` does: it went out as the key `"null"`, so unrelated writes on the same endpoint shared it and the second was answered with the first one's result or a `ConflictError`.
- An invalid `Date`, such as `new Date('31/12/2026')`, throws an `InvalidArgumentError` before anything is sent: in a body it went out as `null`, so `expires_at` on `paymentLinks.update()` or `coupons.update()` cleared the expiry, and in a query such as `created_from` it threw a bare `RangeError`.
- A `timeout` above 2,147,483 seconds, the longest a Node.js timer holds (about 24.8 days), waits that long instead of failing every request: such a timeout fired after a millisecond, and one above 4,294,967 seconds threw a `RangeError`.
- `apiKeys.revoke()` and `members.remove()` return normally when repeated with the same idempotency key after their answer was lost, as the library's own retry does: the API keeps no answer for them and replies with a replayed conflict saying the first request succeeded, which threw a `ConflictError` though the key was revoked or the member removed. `update()` on either still throws it.
- `ConnectionError` and `ConflictError` gain `idempotencyKey`, the `Idempotency-Key` the request was sent with, the one the library made up included, so a write whose answer never came can be repeated safely under it; `null` for a read, or with retries off and no key given.
- `Webhook.constructEvent()`, `constructEventFromRequest()` and `verifySignature()` read a `tolerance` of `null` as the 300-second default, as `undefined` is read, rather than turning the age check off, and their types take `null`.

## 0.2.11 - 2026-11-29

- Billing details: a customer's business name, tax or VAT number and billing address. `charge.customer`, in the API's answers and in every webhook's `data.charge.customer`, gains `businessName`, `taxId` and `address`, read after `name`: `address` is an `Address` (the class `account.business.address` uses, with `line1`, `line2`, `city`, `postalCode`, `state` and `country`) or `null` when none was given, `country` is an ISO 3166 two-letter code in capitals, `state` a code such as `TX` where the country's list knows it, and a European VAT number comes back in capitals with no separators and its country prefix, such as `DE123456789`. The `customer` parameter of `charges.create()` takes `business_name`, `tax_id` and `address` (typed as `AddressParams`, where `country` is required whenever another part is given).
- `paymentLinks.create()` and `update()` take `collect_billing_details`, and `link.collectBillingDetails` reads it: the link's checkout then asks the customer for their billing details.
- `invoice` gains `customerBusinessName`, `customerTaxId`, `customerAddress` (an `Address` or `null`) and `collectBillingDetails`, in the API's answers and in `invoice.*` webhooks, and `invoices.create()` takes `customer_business_name`, `customer_tax_id`, `customer_address` and `collect_billing_details`. Invoices have no update call.
- `Customer`, `Invoice` and `PaymentLink` have new properties, so code building one itself needs them. Everything else is unchanged.

## 0.2.10 - 2026-11-28

- `RefundRequest` gains `detectedTxid`, the transfer the chain shows at the customer's address. A refund request no longer records a transfer it found by its amount alone, since others may pay that address too: while `txid` is null, `detectedTxid` names one that fits and the status stays `awaiting_transfer` until you give it to `markRefundSent()`. `txid` is now only the hash you gave.
- The README says to give an ID of more than 15 digits in `metadata` as a string, since JavaScript rounds a JSON number above `Number.MAX_SAFE_INTEGER`.

## 0.2.9 - 2026-11-26

- Refund requests, the refunds the dashboard starts, through the API: `charges.startRefund()` sets part of a paid charge aside for a refund and, without an `address`, asks the customer for one, emailing them the link when the charge has their email; `setRefundAddress()` gives the address they gave you, `markRefundSent()` the hash of the transaction you sent the refund in, which the chain is looked at for straight away, `completeRefund()` records it on your word, with its `txid` when there is one, `resendRefundLink()` emails the link again and `cancelRefund()` frees what it set aside. `refundRequests()` lists a charge's refund requests, newest first, and `retrieveRefundRequest()` reads one. Each answers with a `RefundRequest`, whose `status` is one of the new `RefundRequestStatus` values (`awaiting_address`, `awaiting_transfer`, `confirming`, `refunded`, `canceled` or `expired`), with `addressUrl`, the page the customer gives the address on, the transfer the chain shows, and the `Refund` it was recorded as. Their params are typed as `RefundRequestCreateParams`, `RefundAddressParams`, `RefundSentParams` and `RefundCompleteParams`. All of them need `charges:refund`, reads included, and the six writes take an `idempotencyKey` as every write does. VeliraPay never sends the refund: you do, from your own wallet.
- `Refund`, what `charge.refunds` and `refundRequest.refund` hold, gains `number`, its credit note's number such as `CN-0001`, `fiatAmount`, what it is worth in the charge's fiat currency at the locked rate, `creditNoteUrl`, the printable credit note, and `confirmedOnChainAt`, when the chain showed it landing, `null` for a refund recorded on your word. All four are `null` in a payload that leaves them out.
- `invoices.create()` takes a `tax_rate` on each item, in percent, and a `discount_percent` or a `discount_amount` taken off the items before tax, numbers sent as decimal strings like every amount. The API ignored all three before 2026-11-26 and now bills the total they come to, so code that already passed them will create invoices for a different amount than before.
- `invoice.subtotal`, `discount`, `discountPercent` and `tax`, and each item's `taxRate`, in the API's answers and in `invoice.*` webhooks alike: the breakdown of an invoice with tax or a discount, as decimal strings, and `null` for an invoice without one or in a payload that leaves them out.
- Added the activity actions `refund.requested` and `refund.canceled`, and `accounting.connected` and `accounting.disconnected`, the last two among the sensitive ones.

## 0.2.8 - 2026-11-24

- Added the activity actions `auth.browser_signed_out`, `auth.email_change_undone`, `claude.linked` and `claude.unlinked`, all four among the sensitive ones.
- `charge.acceptedAt`, and `paidAt` and `acceptedAt` on each of `invoice.charges`, in the API and in webhooks: when the merchant accepted a short or late payment as paid, which is how the charge became paid, and null when the payment itself covered it. Check it before fulfilling an order, since a payment may be accepted only to refund it.
- `InvoiceCharge` gains `paidAt` and `acceptedAt`, so code building one, or comparing them whole, needs the new members.
- The unused part of a payout's network reserve is described as kept as part of the payout's network cost, which is what the settlement terms now say for every payment.

## 0.2.7 - 2026-11-20

- Added `Asset.USDT_SOLANA` and `Asset.USDC_SOLANA` and the seven activity actions for team creation and deletion, account deletion, recovery codes and data exports.
- Clarified how the payment's settlement terms apply to unused network reserves.

## 0.2.6 - 2026-11-17

- Typed checkout questions. `paymentLinks.create()` and `update()` take, for each of up to ten `custom_fields`, a `type` (one of the new `QuestionType` values: `text`, `textarea`, `number`, `email`, `phone`, `url`, `date`, `select`, `checkbox` or `country`), a `placeholder`, a `help` line, a select's `options`, `min` and `max` as strings, and for text a `pattern` with its `pattern_hint`, typed as `CheckoutQuestionParams`. Only `label` is needed now: `{ label, required }` alone is still a short text question, as before.
- `CheckoutQuestion`, what `link.customFields` holds, gains `type`, `placeholder`, `help`, `options`, `min`, `max`, `pattern` and `patternHint`: `type` is `'text'` for a link saved before types, and the settings a question does not use are `null`. `CustomFieldAnswer`, what `charge.customFields` holds in the API and in webhooks, gains `type`, `'text'` for details given when creating the charge or kept before types; `value` stays a string. Code that builds these objects itself needs the new properties.
- Lightning is removed: `Asset.BTC_LIGHTNING`, `AddressNetwork.Lightning` (`'lightning'`) and `charge.paymentRequest` are gone, because VeliraPay no longer offers Bitcoin over Lightning. The API never returned them for anyone, since no account ever had Lightning switched on.

## 0.2.5 - 2026-11-15

- An invoice must name its customer: `invoices.create()` needs `customer_name`, `customer_email` or both, and a name alone, such as the buyer's username on your site, is enough. Without either, it throws a `ValidationError` on `customer_name` and creates nothing, so an invoice that names nobody, which 0.2.4 described, can no longer be created. The types do not change, since either may be left out: `invoice.customerName` is `null` for an invoice given only an email, and `invoice.customerEmail` for one given only a name. `customer_email` is still required with `send_email`, and an invoice without one still cannot be sent or reminded.
- The README and doc comments now say so, and no longer describe an invoice that whoever has its link can pay.

## 0.2.4 - 2026-11-15

- `invoices.create()` no longer needs `customer_name` or `customer_email`: an invoice that names nobody can be paid by whoever has its link. `customer_email` is still required with `send_email`: without it, `create()` throws a `ValidationError` on `customer_email` and creates nothing, and `invoices.send()` throws the same for an invoice that has none.
- `invoice.customerName` and `invoice.customerEmail` are typed `string | null`, and are `null` for an invoice that names nobody, where they would have read `''`. TypeScript code that hands either to something expecting a `string` needs a check first. Invoices created with both read exactly as before.
- `invoices.create()` takes `expires_at`, a `Date` or a string, as payment links do: a bare date ends at 23:59:59 UTC, and a timestamp is read in the offset it names. Once it has passed, the invoice takes no new payments, though one the customer already started can still be finished, and an invoice still unpaid once nothing is under way is voided on its own, with `invoice.voided`. `invoice.expiresAt` reads it back, as a `Date` or `null`. `invoices.send()` throws a `ConflictError` once the invoice has expired.
- `invoices.create()` takes `success_message`, up to 1,000 characters, what the customer is told once they have paid in place of the account's own message, and `invoice.successMessage` reads it back.
- The invoice in `invoice.*` webhooks now carries `expiresAt`, `overdue`, `documentUrl`, `successUrl`, `cancelUrl` and `successMessage`, as the API's does. They are `null` in deliveries made before 2026-11-15, which left them out.

## 0.2.3 - 2026-11-14

- `charge.switchedFrom`, typed `OriginalQuote`: a charge's first quote (`asset`, `assetAmount`, `exchangeRate` and `switchedAt`), once it was quoted again in another coin. TRX and USDT on Tron are paid into the same addresses, so when a charge closes, expired or canceled, with nothing of its own coin while the other one arrived, VeliraPay quotes it again in the coin that arrived: `asset`, `assetAmount`, `exchangeRate` and `networkSurcharge` then describe that coin, `fiatAmount` is unchanged, and the transfer is a late payment for you to accept. A charge switches at most once, so `asset` can change once: read the coin from each payload rather than remembering the one the charge was created with. It is `null` for every charge that never switched, and its amounts carry all 18 decimal places in webhooks, as the charge's do.
- `charge.processingTerms`, typed `ProcessingTerms`: the processing fee fixed when the charge was quoted, as `percent` (a decimal string such as `'1.75'`) and `maxForwardingPercent` (such as `10`), the most passing a managed payment on may cost, in percent of your share. It is `null` for older charges and for VeliraPay's own billing. The API's charges and the charges in webhooks have carried it since 2026-11-14.
- Both are read the same in the API's answers, the charges events carry and webhooks, and are `null` in a payload that leaves them out.
- `payout.merchantNetworkReserve`, typed `NetworkReserve`: what of the merchant's share was set aside for the network costs of a payout whose exact cost is not known when it is sent, as for ETH and the other EVM chains' own coins, TRX and Lightning routing, under the processing terms charges now carry. `reserved` is what was set aside, `payoutCost` what forwarding cost, `sweepBudget` and `sweepCost` what was set aside for and spent on sweeping VeliraPay's fee to its cold wallet, `sweepAvailable` what is left of that budget, `held` what is still held for the merchant, and `residual` what was left unused once every cost is known, which stays owed to the merchant and is recorded rather than sent back. All are decimal strings in the payout's coin; `payoutCost`, `sweepCost` and `residual` are `null` until known. It is `null` for older charges, the Bitcoin family, USDT and USDC forwarders and payouts not sent yet, in `payouts.retrieve()`, `list()` and the `payout.sent` and `payout.confirmed` webhooks alike.

## 0.2.2 - 2026-11-12

- `charge.customer.ipCountry`, `ipAsn` and `ipNetwork`: what VeliraPay works out from the customer's IP address, in the API's answers and in webhooks alike. `ipCountry` is the country the hosted checkout placed the address in, as an ISO 3166 two-letter code or `T1` for Tor, and `null` for a charge created through the API; `ipAsn` is the number of the network (autonomous system) the address belongs to, and `ipNetwork` who runs it, such as `24940` and `'Hetzner Online GmbH'`. A customer on a hosting company's network is often a bot or someone hiding behind a server. They are read only, and `null` in a payload that leaves them out.

## 0.2.1 - 2026-11-12

- `invoices.create()` takes `success_url` and `cancel_url`, public https:// addresses the invoice's page and its charges' checkout offer the customer a way back to: a button once they have paid, and a link while it is open. `invoice.successUrl` and `invoice.cancelUrl` read them back, and are `null` in webhooks, which leave them out.

## 0.2.0 - 2026-11-12

### Breaking

- `MemberRole` now has `owner` too, which members can be: a `switch` over it that covers every role needs a case for it. Invitations and role changes take the new `AssignableMemberRole`, which leaves owner out. Nothing changes at runtime.
- An `idempotencyKey` that is empty or only whitespace throws an `InvalidArgumentError` before anything is sent. It used to go out as an empty header, which the API reads as no key, so a retried write could be carried out twice.

### Added

- Constants for the API's other value sets, each an object with a type of the same name: `Currency`, `MemberRole`, `AddressNetwork` (the networks payout addresses are for), `CheckoutAppearance`, `WebhookDeliveryStatus`, `PlanName`, `AccountType`, `CheckoutLocale` and `ActivityAction`, every action the activity log records. Methods take them or plain strings.
- Fields that hold one of these, a coin, a currency, a mode, a permission or an event type are typed with it, such as `payoutAddress.network`, `account.plan`, `member.role`, `activity.action`, `apiKey.permissions`, `invoice.charges[].status` and `webhookEndpoint.events`. They stay strings, so a value the API adds later still reads, and nothing breaks.
- Every constant, the existing ones too, is frozen, so no code can change one by mistake.
- The overview's other figures, which only `get()` could read before: `overview.period`, `funnel`, `attention`, `assets`, `topPaymentLinks`, `setup` and `daily`, typed `OverviewPeriod`, `OverviewFunnel` (with `OverviewFunnelAsset`), `OverviewAttention` (with `OverviewChargeAmount` and `OverviewWaitingPayouts`), `OverviewAsset`, `OverviewPaymentLink`, `OverviewSetup` and `OverviewDay`. Amounts stay strings, and days are `Date`s at midnight UTC.
- What answers carry besides their objects: every `Page` has the `meta` the API sent and the `mode` of the lists that say it, the coins on offer and the activity log; `assets.list()` answers with an `AssetPage`, whose `currencies` are those prices can be asked in; and the overview has its `mode`. `payoutAddresses.list()` and `payouts.summary()` stay plain arrays: their mode is `velirapay.mode()`, and whether an owner lets API keys change payout addresses is `account.apiPayoutAddressChanges`.
- `ConflictError.wasReplayed()`, true for the 409 the API gives a repeat of `apiKeys.create()`, `webhookEndpoints.create()` or `rotateSecret()` whose first answer carried the new key or secret, which it never keeps. That includes the library's own retry after an answer was lost: the write was carried out, but the key or secret cannot be shown again. The three methods' docs say how to recover, and `idempotencyKey`'s no longer promises the first answer to every repeat.
- `charge.paymentLinkTitle` and `charge.invoiceNumber`: the title of the payment link and the number of the invoice a charge in a webhook names. The API's answers only give their codes, so both are null there; `paymentLink` and `invoice` keep giving the codes everywhere.
- The README covers the whole library, as the PHP library's does: the lowest prices and minimums, network surcharges, Lightning, short and late payments, payouts and payout addresses, webhook endpoints and what to do when the answer carrying a secret is lost, the account and its payment settings, the overview, the activity log, members, API keys, Pro, the constants, the `baseUrl` option, the retry of a 409 that is still being processed and `UnexpectedResponseError`. Every example type-checks under TypeScript's `strict`; the webhook example no longer reads `event.charge.id` without checking that there is a charge.

### Fixed

- The charges events carry are typed `ApiCharge`, since the API always sends their checkout page: `event.charge?.checkoutUrl` is a `string`, where 0.1.1 said events left it out. Only charges in webhooks lack it. Nothing changes at runtime.
- A network failure from a `fetch` you pass, such as node-fetch's `FetchError` of the `system` type or an error with a code such as `ECONNRESET`, is retried with the same idempotency key and then thrown as a `ConnectionError` whose `cause` is the original, as the built-in fetch's are. Before, it escaped as it was after one attempt. An error a `fetch` throws for any other reason still passes straight through.
- Amounts given as numbers are sent as decimal strings without an exponent. The API reads a JSON number below 0.0001, such as a refund of `0.00005` BTC, in exponent notation and refused it. A number is rounded first to the 14 significant digits the API read it with, so `0.1 + 0.2` still reaches it as `0.3`, and `0.00005` now goes out as `'0.00005'`. This covers charge, refund and simulated amounts, invoice totals, quantities and unit prices, payment link prices and limits, coupon discounts and minimums, and the payment tolerances; other numbers, such as `max_redemptions` and metadata values, stay numbers. A number that is not finite, or one with a fraction and 15 or more digits before its point, both of which the API refused, is refused before anything is sent. Strings go out as given, and `velirapay.request()` sends its body as it is.
- Cloudflare's 520 to 524, its answers when it gets nothing from VeliraPay, are retried like 502, 503 and 504, reads and writes alike, since a retried write carries the same idempotency key.
- The README's charge examples and the docs of `idempotencyKey` no longer use the bare order number as the idempotency key, which would send a customer coming back after the charge expired to that expired charge for a day. They use keys such as `order-1042-attempt-1`, and say to reuse a key only to retry the same request and to give a new attempt, such as a charge replacing an expired one, a new key.

## 0.1.1 - 2026-11-12

- The charges that `charges.create()`, `retrieve()`, `list()`, `iterator()`, `cancel()`, `recordRefund()`, `send()`, `accept()` and `simulate()` answer with are typed `ApiCharge`, whose `checkoutUrl` is a `string`, so `res.redirect(303, charge.checkoutUrl)` compiles under TypeScript's `strict`. Charges in webhooks and events keep `checkoutUrl: string | null`, since webhooks leave it out. Nothing changes at runtime.

## 0.1.0 - 2026-11-12

The first version, covering what the PHP library covers as of its 0.6.5:

- `VeliraPayClient` with `account`, `assets`, `charges`, `paymentLinks`, `invoices`, `coupons`, `payouts`, `payoutAddresses`, `events`, `webhookEndpoints`, `overview`, `activity`, `apiKeys`, `members`, `invitations` and `billing`, each answering with typed objects that keep every attribute the API sent (`get()`, `toJSON()`).
- `Page` for lists, with `nextPage()` and `autoPagingIterator()`, and `iterator()` on every paged list for `for await`.
- An error class per kind of failure, all extending `VeliraPayError`: `AuthenticationError`, `PermissionError`, `NotFoundError`, `ConflictError`, `ValidationError`, `RateLimitError`, `ServerError`, `InvalidRequestError`, `UnexpectedResponseError`, `ConnectionError`, `SignatureVerificationError` and `InvalidArgumentError`.
- Retries of network errors, rate limits and outages, with an `Idempotency-Key` on every write so a retried one is carried out once.
- `Webhook.constructEvent()` and `constructEventFromRequest()`, which check the signature, the second one sent for a day after a secret is rotated, and its age.
- `Asset` also has `BTC_LIGHTNING`, `ETH_BASE`, `ETH_ARBITRUM` and `POL`, which the API's contract defines, and charges and coins read the `network_surcharge` the API sends, and charges its `payment_request`.
- ES module and CommonJS builds with their type definitions, for Node.js 22 or later, without dependencies.
