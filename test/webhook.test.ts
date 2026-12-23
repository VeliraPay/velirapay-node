import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Asset, EventType, FeePayer, InvalidArgumentError, SignatureVerificationError, Webhook, WebhookEvent } from '../src/index.ts';
import { payload } from './support.ts';

const SECRET = 'whsec_2b7Qf9LkXw3NcR8vT1mZ5pYs0HdJ4gUe6AoKiVbE';

/** Construct the event of a fixture, signed now. */
function signed(name: string): WebhookEvent {
    const raw = payload(name);

    return Webhook.constructEvent(raw, Webhook.signatureHeader(raw, SECRET), SECRET);
}

test('an answer delivered before types reads as short text', () => {
    const delivery = JSON.parse(payload('legacy_webhook_charge')) as { data: { charge: { custom_fields: unknown[] } } };
    delivery.data.charge.custom_fields = [{ label: 'Country', value: 'GB' }];
    const raw = JSON.stringify(delivery);

    const charge = Webhook.constructEvent(raw, Webhook.signatureHeader(raw, SECRET), SECRET).charge;

    assert.deepEqual(charge?.customFields, [{ label: 'Country', value: 'GB', type: 'text' }]);
});

test('a signed charge delivery is verified and parsed', () => {
    const event = signed('legacy_webhook_charge');

    assert.equal(event.id, '5f0c6f5e-8d1b-4a53-9a57-3c2b1d0e9f87');
    assert.equal(event.eventId, '9b1f7a3e-2c4d-4e8f-a6b0-1d2c3e4f5a6b');
    assert.equal(event.type, 'charge.paid');
    assert.equal(event.is(EventType.ChargePaid), true);
    assert.equal(event.isLiveMode(), true);
    assert.equal(event.test, false);
    assert.deepEqual(event.createdAt, new Date('2026-09-20T10:05:42Z'));
    assert.equal(event.invoice, null);
    assert.equal(event.transaction, null);

    const charge = event.charge;
    assert.ok(charge !== null);
    assert.equal(charge.id, 'k3v9x2m7q8wz');
    assert.equal(charge.isPaid(), true);
    assert.equal(charge.paymentLink, 'p4n8r2t6y1ua');
    assert.equal(charge.paymentLinkTitle, 'Pro plan');
    assert.equal(charge.invoice, null);
    assert.equal(charge.invoiceNumber, null);
    assert.equal(charge.assetAmount, '0.002500000000000000');
    assert.equal(charge.transactions[0]?.confirmations, 2);
    assert.equal(charge.transactions[0]?.requiredConfirmations, 2);
    assert.equal(charge.customer.ipAddress, '203.0.113.7');
    assert.equal(charge.customer.ipCountry, 'DE');
    assert.equal(charge.customer.ipAsn, 24940);
    assert.equal(charge.customer.ipNetwork, 'Hetzner Online GmbH');
    assert.equal(charge.customer.email, 'ada@example.com');
    assert.equal(charge.customer.businessName, 'Analytical Engines Ltd');
    assert.equal(charge.customer.taxId, 'DE123456789');
    assert.equal(charge.customer.address?.city, 'Austin');
    assert.equal(charge.customer.address?.country, 'US');
    assert.deepEqual(charge.customer.metadata, {});
    assert.deepEqual(charge.customFields, [{ label: 'Country', value: 'GB', type: 'country' }]);
    assert.deepEqual(charge.metadata, { order_id: '1042' });
    assert.deepEqual(charge.refunds, []);
    assert.equal(charge.checkoutUrl, null);

    // @ts-expect-error A charge in a webhook has no checkout page, so its checkoutUrl stays string | null.
    const checkoutUrl: string = charge.checkoutUrl;
    assert.equal(checkoutUrl, null);
});

test("a delivery whose customer leaves out the IP address's country and network reads them as null", () => {
    const delivery = JSON.parse(payload('legacy_webhook_charge')) as { data: { charge: { customer: Record<string, unknown> } } };
    const { ip_country: _country, ip_asn: _asn, ip_network: _network, ...customer } = delivery.data.charge.customer;
    delivery.data.charge.customer = customer;
    const raw = JSON.stringify(delivery);

    const charge = Webhook.constructEvent(raw, Webhook.signatureHeader(raw, SECRET), SECRET).charge;

    assert.ok(charge !== null);
    assert.equal(charge.customer.ipAddress, '203.0.113.7');
    assert.equal(charge.customer.ipCountry, null);
    assert.equal(charge.customer.ipAsn, null);
    assert.equal(charge.customer.ipNetwork, null);
});

test('a charge that paid an invoice names the invoice', () => {
    const charge = signed('legacy_webhook_invoice_charge').charge;

    assert.ok(charge !== null);
    assert.equal(charge.invoice, 'w7c2h5j9d3kx');
    assert.equal(charge.invoiceNumber, 'INV-0042');
    assert.equal(charge.paymentLink, null);
    assert.equal(charge.paymentLinkTitle, null);
    assert.deepEqual(charge.metadata, {});
});

test('a payment detected delivery carries the transfer that was seen', () => {
    const event = signed('legacy_webhook_payment_detected');

    assert.equal(event.is(EventType.ChargePaymentDetected), true);
    assert.equal(event.charge?.isPending(), true);

    const transaction = event.transaction;
    assert.ok(transaction !== null);
    assert.equal(transaction.txid, '7d1c5e9a3b2f8e6d4c0a9b8e7f6d5c4b3a2918f7e6d5c4b3a29180f7e6d5c4b3');
    assert.equal(transaction.amount, '0.002500000000000000');
    assert.equal(transaction.confirmations, 0);
    assert.equal(transaction.requiredConfirmations, 2);
    assert.equal(transaction.credited, false);
    assert.ok(transaction.explorerUrl?.startsWith('https://mempool.space/tx/'));
    assert.deepEqual(transaction.seenAt, new Date('2026-09-20T09:58:12Z'));
});

test('a late payment to a charge quoted again in the coin that arrived carries its first quote, untrimmed', () => {
    const event = signed('legacy_webhook_late_payment');

    assert.equal(event.is(EventType.ChargeLatePayment), true);
    assert.equal(event.transaction?.amount, '13.490000000000000000');

    const charge = event.charge;
    assert.ok(charge !== null);
    assert.equal(charge.isExpired(), true);
    assert.equal(charge.asset, Asset.USDT_TRON);
    assert.equal(charge.assetAmount, '13.490000000000000000');
    assert.equal(charge.networkSurcharge, '2.500000000000000000');
    assert.equal(charge.exchangeRate, '1.000000000000000000');
    assert.equal(charge.fiatAmount, '10.99');
    assert.deepEqual(charge.processingTerms, { percent: '1.75', maxForwardingPercent: 10 });
    assert.deepEqual(charge.switchedFrom, {
        asset: Asset.TRX,
        assetAmount: '36.633334000000000000',
        exchangeRate: '0.300000000000000000',
        switchedAt: new Date('2026-11-14T12:05:49Z'),
    });
});

test('deliveries say who pays the processing fee, and a charge whose customer pays it carries the surcharge, untrimmed', () => {
    const charged = JSON.parse(payload('legacy_webhook_charge')) as { data: { charge: Record<string, unknown> } };
    charged.data.charge['processing_surcharge'] = '0.000006300000000000';
    charged.data.charge['processing_fee_paid_by'] = 'customer';
    const invoiced = JSON.parse(payload('legacy_webhook_invoice')) as { data: { invoice: Record<string, unknown> } };
    invoiced.data.invoice['processing_fee_paid_by'] = 'customer';
    const [rawCharge, rawInvoice] = [JSON.stringify(charged), JSON.stringify(invoiced)];

    const charge = Webhook.constructEvent(rawCharge, Webhook.signatureHeader(rawCharge, SECRET), SECRET).charge;
    const invoice = Webhook.constructEvent(rawInvoice, Webhook.signatureHeader(rawInvoice, SECRET), SECRET).invoice;

    assert.equal(charge?.processingFeePaidBy, FeePayer.Customer);
    assert.equal(charge?.processingSurcharge, '0.000006300000000000');
    assert.equal(invoice?.processingFeePaidBy, FeePayer.Customer);
    assert.equal(signed('legacy_webhook_charge').charge?.processingFeePaidBy, FeePayer.Merchant);
    assert.equal(signed('legacy_webhook_charge').charge?.processingSurcharge, null);
    assert.equal(signed('legacy_webhook_invoice').invoice?.processingFeePaidBy, null);
});

test('a payout delivery carries the charge and its payout', () => {
    const event = signed('legacy_webhook_payout');

    assert.equal(event.is(EventType.PayoutConfirmed), true);
    assert.equal(event.charge?.id, 'k3v9x2m7q8wz');
    assert.equal(event.transaction, null);

    const payout = event.payout;
    assert.ok(payout !== null);
    assert.equal(payout.charge, 'k3v9x2m7q8wz');
    assert.equal(payout.isSent(), true);
    assert.equal(payout.sentAmount, '0.002425');
    assert.equal(payout.networkFee, '0.0000044');
    assert.equal(payout.payoutTxid, 'cc9a3e0b5629235194a6174d805c55df5554c94e2b4de8dc584db2091cc5cacf');
    assert.deepEqual(payout.confirmedAt, new Date('2026-09-20T10:41:02Z'));
    assert.equal(payout.merchantNetworkReserve, null);
});

test("a payout sent before its cost is known carries what of the merchant's share was set aside", () => {
    const event = signed('legacy_webhook_payout_sent');

    assert.equal(event.is(EventType.PayoutSent), true);
    assert.equal(event.charge?.asset, Asset.ETH);

    const payout = event.payout;
    assert.ok(payout !== null);
    assert.equal(payout.isSent(), false);
    assert.equal(payout.networkFee, null);
    assert.equal(payout.sentAmount, '0.048725');
    assert.deepEqual(payout.merchantNetworkReserve, {
        reserved: '0.0004',
        payoutCost: null,
        sweepBudget: '0.0001',
        sweepCost: '0',
        sweepAvailable: '0.0001',
        held: '0.0001',
        residual: null,
    });
});

test('only a payout delivery carries a payout', () => {
    assert.equal(signed('legacy_webhook_charge').payout, null);
});

test('a signed invoice delivery is parsed', () => {
    const event = signed('legacy_webhook_invoice');

    assert.equal(event.type, 'invoice.paid');
    assert.equal(event.isLiveMode(), false);
    assert.equal(event.charge, null);

    const invoice = event.invoice;
    assert.ok(invoice !== null);
    assert.equal(invoice.id, 'w7c2h5j9d3kx');
    assert.equal(invoice.isPaid(), true);
    assert.equal(invoice.overdue, false);
    assert.equal(invoice.documentUrl, 'https://velirapay.com/i/w7c2h5j9d3kx/document');
    assert.equal(invoice.successUrl, 'https://example.com/orders/1042');
    assert.equal(invoice.cancelUrl, null);
    assert.equal(invoice.customerBusinessName, 'Hopper Computing');
    assert.equal(invoice.customerTaxId, 'DE123456789');
    assert.equal(invoice.customerAddress?.state, 'TX');
    assert.equal(invoice.collectBillingDetails, true);
    assert.equal(invoice.successMessage, 'Thanks, Grace. Your hosting is renewed.');
    assert.deepEqual(invoice.charges.map((charge) => charge.id), ['m2q7w4e9r1ty', 'z8x6c4v2b0nm']);
    assert.equal(invoice.charges[0]?.acceptedAt, null);
    assert.deepEqual(invoice.charges[1]?.paidAt, new Date('2026-09-22T16:40:02Z'));
    assert.deepEqual(invoice.charges[1]?.acceptedAt, new Date('2026-09-22T16:40:02Z'));
    assert.deepEqual(invoice.dueAt, new Date('2026-10-15T00:00:00Z'));
    assert.deepEqual(invoice.expiresAt, new Date('2026-10-31T23:59:59Z'));
});

test("an invoice delivery carries the invoice's tax and discount, null in deliveries that leave them out", () => {
    const delivery = JSON.parse(payload('legacy_webhook_invoice')) as { data: { invoice: Record<string, unknown> & { items: Record<string, unknown>[] } } };
    const older = signed('legacy_webhook_invoice').invoice;
    Object.assign(delivery.data.invoice, { amount: '1188.00', subtotal: '1250.00', discount: '125.00', discount_percent: '10.00', tax: '63.00' });
    Object.assign(delivery.data.invoice.items[0] ?? {}, { tax_rate: '7.00' });
    Object.assign(delivery.data.invoice.items[1] ?? {}, { tax_rate: null });
    const raw = JSON.stringify(delivery);

    const invoice = Webhook.constructEvent(raw, Webhook.signatureHeader(raw, SECRET), SECRET).invoice;

    assert.equal(invoice?.subtotal, '1250.00');
    assert.equal(invoice?.discount, '125.00');
    assert.equal(invoice?.discountPercent, '10.00');
    assert.equal(invoice?.tax, '63.00');
    assert.equal(invoice?.items[0]?.taxRate, '7.00');
    assert.equal(invoice?.items[1]?.taxRate, null);
    assert.equal(older?.subtotal, null);
    assert.equal(older?.discount, null);
    assert.equal(older?.discountPercent, null);
    assert.equal(older?.tax, null);
    assert.equal(older?.items[0]?.taxRate, null);
});

test('signatures made by VeliraPay are accepted', () => {
    const raw = '{"id":"5f0c6f5e-8d1b-4a53-9a57-3c2b1d0e9f87","event_id":"9b1f7a3e-2c4d-4e8f-a6b0-1d2c3e4f5a6b","event":"charge.paid","mode":"live","created_at":"2026-09-20T10:05:42.000000Z","data":{"charge":{"code":"k3v9x2m7q8wz","status":"paid"}}}';
    const header = 't=1790000000,v1=a7a0dd3b10e4302cf840472806bb1c3a75453b7f8a6975c6475f92d58826df35';

    Webhook.verifySignature(raw, header, SECRET, 300, 1790000060);
    Webhook.verifySignature(Buffer.from(raw), header, SECRET, 300, 1790000060);

    assert.equal(Webhook.signatureHeader(raw, SECRET, 1790000000), header);
});

test('the bytes of the body are signed, whether given as a string or a Buffer', () => {
    const raw = payload('legacy_webhook_charge').replace('Pro plan, 1 year', 'Zoë’s plan, 1 year');
    const header = Webhook.signatureHeader(raw, SECRET);

    assert.equal(Webhook.signatureHeader(Buffer.from(raw, 'utf8'), SECRET, Number(header.slice(2, header.indexOf(',')))), header);
    assert.equal(Webhook.constructEvent(Buffer.from(raw, 'utf8'), header, SECRET).charge?.description, 'Zoë’s plan, 1 year');
    assert.equal(Webhook.constructEvent(new Uint8Array(Buffer.from(raw, 'utf8')), header, SECRET).id, '5f0c6f5e-8d1b-4a53-9a57-3c2b1d0e9f87');
});

test('a changed payload is rejected', () => {
    const raw = payload('legacy_webhook_charge');
    const header = Webhook.signatureHeader(raw, SECRET);

    assert.throws(() => Webhook.constructEvent(raw.replace('150.00', '1.00'), header, SECRET), SignatureVerificationError);
});

test('a signature made with another secret is rejected', () => {
    const raw = payload('legacy_webhook_charge');

    assert.throws(() => Webhook.constructEvent(raw, Webhook.signatureHeader(raw, 'whsec_other'), SECRET), { name: 'SignatureVerificationError', message: /does not match/ });
});

test('an old signature is rejected unless the tolerance is off', () => {
    const raw = payload('legacy_webhook_charge');
    const header = Webhook.signatureHeader(raw, SECRET, Math.floor(Date.now() / 1000) - 301);

    Webhook.verifySignature(raw, header, SECRET, 0);

    assert.throws(() => Webhook.verifySignature(raw, header, SECRET), { name: 'SignatureVerificationError', message: /more than the 300 allowed/ });
});

test('a tolerance of null keeps the default age check, as leaving it out does, rather than turning it off', async () => {
    const raw = payload('legacy_webhook_charge');
    const now = Math.floor(Date.now() / 1000);
    const old = Webhook.signatureHeader(raw, SECRET, now - 301);
    const expected = { name: 'SignatureVerificationError', message: /more than the 300 allowed/ };

    assert.throws(() => Webhook.verifySignature(raw, old, SECRET, null), expected);
    assert.throws(() => Webhook.constructEvent(raw, old, SECRET, null), expected);
    await assert.rejects(Webhook.constructEventFromRequest(new Request('https://shop.example/webhooks/velirapay', { method: 'POST', headers: { [Webhook.SIGNATURE_HEADER]: old }, body: raw }), SECRET, null), expected);

    Webhook.verifySignature(raw, Webhook.signatureHeader(raw, SECRET, 1790000000), SECRET, null, 1790000300);
});

test('a signature from the future is held to the same tolerance', () => {
    const raw = payload('legacy_webhook_charge');
    const header = Webhook.signatureHeader(raw, SECRET, 1790000000);

    Webhook.verifySignature(raw, header, SECRET, 300, 1790000000 - 300);

    assert.throws(() => Webhook.verifySignature(raw, header, SECRET, 300, 1790000000 - 301), { message: 'The signature is 301 seconds away from now, more than the 300 allowed.' });
});

test('one matching signature among several is enough', () => {
    const raw = payload('legacy_webhook_charge');
    const [timestamp, signature] = Webhook.signatureHeader(raw, SECRET).split(',');

    const event = Webhook.constructEvent(raw, `${timestamp},v1=${'0'.repeat(64)},${signature}`, SECRET);

    assert.equal(event.type, 'charge.paid');
});

test('during a secret rotation, either secret verifies the delivery', () => {
    const raw = payload('legacy_webhook_charge');
    const previousSecret = 'whsec_previousXw3NcR8vT1mZ5pYs0HdJ4gUe6AoKiVbE';
    const [timestamp, newSignature] = Webhook.signatureHeader(raw, SECRET, 1790000000).split(',');
    const [, oldSignature] = Webhook.signatureHeader(raw, previousSecret, 1790000000).split(',');
    const header = `${timestamp},${newSignature},${oldSignature}`;

    Webhook.verifySignature(raw, header, SECRET, 300, 1790000010);
    Webhook.verifySignature(raw, header, previousSecret, 300, 1790000010);

    assert.throws(() => Webhook.verifySignature(raw, header, 'whsec_neither', 300, 1790000010), SignatureVerificationError);
});

test('a signature of another length is a mismatch rather than a crash', () => {
    const raw = payload('legacy_webhook_charge');
    const [timestamp, signature] = Webhook.signatureHeader(raw, SECRET).split(',');

    for (const given of ['v1=abc', `${signature}00`, `${signature!.slice(0, -1)}`, `v1=${signature!.slice(3).toUpperCase()}`]) {
        assert.throws(() => Webhook.constructEvent(raw, `${timestamp},${given}`, SECRET), { name: 'SignatureVerificationError', message: /does not match/ });
    }
});

test('a negative signature tolerance is a configuration error', () => {
    const raw = payload('legacy_webhook_charge');
    const header = Webhook.signatureHeader(raw, SECRET, 1790000000);

    assert.throws(() => Webhook.verifySignature(raw, header, SECRET, -1, 1790000301), (error: unknown) => error instanceof InvalidArgumentError && error.message.includes('tolerance cannot be negative'));
});

for (const [header, message] of [
    [null, 'header is missing'],
    [undefined, 'header is missing'],
    ['', 'header is missing'],
    ['garbage', 'has no timestamp'],
    ['t=yesterday,v1=abc', 'has no timestamp'],
    ['t=1790000000', 'has no v1 signature'],
    ['t=1790000000,v0=abc', 'has no v1 signature'],
] as const) {
    test(`a malformed header is rejected: ${JSON.stringify(header)}`, () => {
        assert.throws(() => Webhook.constructEvent(payload('legacy_webhook_charge'), header, SECRET), (error: unknown) => error instanceof SignatureVerificationError && error.message.includes(message));
    });
}

test('a header given as a list of values is read', () => {
    const raw = payload('legacy_webhook_charge');
    const [timestamp, signature] = Webhook.signatureHeader(raw, SECRET).split(',');

    assert.equal(Webhook.constructEvent(raw, [timestamp!, signature!], SECRET).type, 'charge.paid');
});

test('an empty secret is a configuration error', () => {
    const raw = payload('legacy_webhook_charge');

    assert.throws(() => Webhook.constructEvent(raw, Webhook.signatureHeader(raw, ''), ''), InvalidArgumentError);
});

test('a body that was already parsed is refused', () => {
    const raw = payload('legacy_webhook_charge');

    assert.throws(() => Webhook.constructEvent(JSON.parse(raw) as string, Webhook.signatureHeader(raw, SECRET), SECRET), { name: 'InvalidArgumentError', message: /raw request body/ });
});

test('a Fetch API request is verified and parsed', async () => {
    const raw = payload('legacy_webhook_charge');
    const request = new Request('https://shop.example/webhooks/velirapay', {
        method: 'POST',
        headers: {
            [Webhook.SIGNATURE_HEADER]: Webhook.signatureHeader(raw, SECRET),
            [Webhook.EVENT_HEADER]: 'charge.paid',
            [Webhook.DELIVERY_HEADER]: '5f0c6f5e-8d1b-4a53-9a57-3c2b1d0e9f87',
        },
        body: raw,
    });

    const event = await Webhook.constructEventFromRequest(request, SECRET);

    assert.equal(event.id, '5f0c6f5e-8d1b-4a53-9a57-3c2b1d0e9f87');
});

test('test deliveries from the dashboard are flagged', () => {
    const raw = '{"id":"3c9e1f7a-5b2d-4e8c-9a1f-7b3d5e9c1a2f","event":"charge.paid","test":true,"mode":"test","created_at":"2026-09-24T09:00:00.000000Z","data":{"charge":{"code":"testab12cd34","status":"paid"}}}';

    const event = Webhook.constructEvent(raw, Webhook.signatureHeader(raw, SECRET), SECRET);

    assert.equal(event.test, true);
    assert.equal(event.eventId, null);
    assert.equal(event.charge?.id, 'testab12cd34');
    assert.equal(event.charge?.processingFeePaidBy, FeePayer.Merchant);
    assert.equal(event.charge?.processingSurcharge, null);
});

test('a sample on a live endpoint keeps its mode without counting as live', () => {
    const raw = '{"event":"charge.paid","test":true,"mode":"live","data":{"charge":{"code":"testab12cd34","status":"paid"}}}';

    const event = Webhook.constructEvent(raw, Webhook.signatureHeader(raw, SECRET), SECRET);

    assert.equal(event.mode, 'live');
    assert.equal(event.test, true);
    assert.equal(event.isLiveMode(), false);
});

test('the verification challenge is recognised and answered', () => {
    const raw = '{"id":"0199f0c2-2b7a-7c0e-9d3a-5e8f1a2b3c4d","event":"webhook.verification","mode":"live","created_at":"2026-10-19T22:00:00.000000Z","data":{"challenge":"c4Lr9xT2mQ7vZ1"}}';

    const event = Webhook.constructEvent(raw, Webhook.signatureHeader(raw, SECRET), SECRET);

    assert.equal(event.isVerification(), true);
    assert.equal(event.isLiveMode(), true);
    assert.equal(event.is(Webhook.VERIFICATION_EVENT), true);
    assert.equal(event.challenge(), 'c4Lr9xT2mQ7vZ1');
    assert.equal(event.challengeResponse(), '{"challenge":"c4Lr9xT2mQ7vZ1"}');
});

test('a secret read with the line break of its file still verifies a delivery', () => {
    const raw = payload('legacy_webhook_charge');

    for (const secret of [`${SECRET}\n`, `${SECRET}\r\n`, ` ${SECRET} `]) {
        assert.equal(Webhook.constructEvent(raw, Webhook.signatureHeader(raw, SECRET), secret).type, 'charge.paid');
        assert.equal(Webhook.signatureHeader(raw, secret, 1790000000), Webhook.signatureHeader(raw, SECRET, 1790000000));
    }
});

test('other deliveries have no challenge to answer', () => {
    const event = signed('legacy_webhook_charge');

    assert.equal(event.isVerification(), false);
    assert.equal(event.challenge(), null);
    assert.equal(event.challengeResponse(), null);
});

test('a signed payload that is not a JSON object is rejected', () => {
    assert.throws(() => Webhook.constructEvent('["charge.paid"]', Webhook.signatureHeader('["charge.paid"]', SECRET), SECRET), InvalidArgumentError);
    assert.throws(() => WebhookEvent.fromPayload(new Uint8Array([0x7b, 0xff, 0x7d])), { name: 'InvalidArgumentError', message: /not valid JSON/ });
});

test('an event keeps what it was sent with', () => {
    const raw = payload('legacy_webhook_charge');
    const event = signed('legacy_webhook_charge');

    assert.deepEqual(JSON.parse(JSON.stringify(event)), JSON.parse(raw));
    assert.equal(event.get('mode'), 'live');
});

test('editing charge metadata leaves the original webhook payload intact', () => {
    const event = signed('legacy_webhook_charge');
    assert.ok(event.charge);

    event.charge.metadata['order_id'] = 'updated';

    assert.deepEqual(event.charge.get('metadata'), { order_id: '1042' });
    assert.deepEqual(JSON.parse(JSON.stringify(event)), JSON.parse(payload('legacy_webhook_charge')));
});
