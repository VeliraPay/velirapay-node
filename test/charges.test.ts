import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Asset, Charge, ChargeStatus, FeePayer, InvalidArgumentError } from '../src/index.ts';
import { body, client, fixture, listResponse, MockFetch, pathOf, queryOf } from './support.ts';

test('a charge is created', async () => {
    const http = new MockFetch().json({ data: fixture('legacy_charge') }, 201);

    const charge = await client(http).charges.create({
        asset: Asset.BTC,
        amount: '150.00',
        currency: 'EUR',
        metadata: { order_id: '1042' },
    }, { idempotencyKey: 'order-1042' });

    const request = http.lastRequest();
    assert.equal(request.method, 'POST');
    assert.equal(pathOf(request), '/v1/charges');
    assert.equal(request.headers.get('Content-Type'), 'application/json');
    assert.equal(request.headers.get('Idempotency-Key'), 'order-1042');
    assert.deepEqual(await body(request), { asset: 'BTC', amount: '150.00', currency: 'EUR', metadata: { order_id: '1042' } });
    assert.ok(charge instanceof Charge);
    assert.equal(charge.id, 'k3v9x2m7q8wz');
    assert.equal(charge.paymentRequestQueued, null);
});

test('a charge is created with everything already known', async () => {
    const http = new MockFetch().json({ data: { ...fixture('legacy_charge'), success_url: 'https://example.com/orders/1042', cancel_url: 'https://example.com/cart', success_message: 'Thank you.', payment_request_queued: false } }, 201);

    const charge = await client(http).charges.create({
        asset: 'BTC',
        amount: '150.00',
        currency: 'EUR',
        custom_fields: [{ label: 'Company', value: 'Analytical Engines' }],
        success_url: 'https://example.com/orders/1042',
        cancel_url: 'https://example.com/cart',
        success_message: 'Thank you.',
        send_email: true,
    });

    const sent = await body(http.lastRequest()) as Record<string, unknown>;
    assert.deepEqual(sent['custom_fields'], [{ label: 'Company', value: 'Analytical Engines' }]);
    assert.equal(sent['send_email'], true);
    assert.equal(charge.paymentRequestQueued, false);
    assert.equal(charge.successUrl, 'https://example.com/orders/1042');
    assert.equal(charge.cancelUrl, 'https://example.com/cart');
    assert.equal(charge.successMessage, 'Thank you.');
});

test('a charge can be emailed, accepted and paid by simulation', async () => {
    const http = new MockFetch();
    const velirapay = client(http);

    http.json({ data: fixture('legacy_charge') });
    await velirapay.charges.send('k3v9x2m7q8wz');
    assert.equal(http.lastRequest().method, 'POST');
    assert.equal(pathOf(http.lastRequest()), '/v1/charges/k3v9x2m7q8wz/send');

    http.json({ data: fixture('legacy_charge') });
    await velirapay.charges.accept('k3v9x2m7q8wz');
    assert.equal(pathOf(http.lastRequest()), '/v1/charges/k3v9x2m7q8wz/accept');

    http.json({ data: fixture('legacy_charge') });
    await velirapay.charges.simulate('k3v9x2m7q8wz');
    assert.equal(pathOf(http.lastRequest()), '/v1/charges/k3v9x2m7q8wz/simulate');
    assert.equal(await http.lastRequest().text(), '');

    http.json({ data: fixture('legacy_charge') });
    await velirapay.charges.simulate('k3v9x2m7q8wz', { amount: '0.001' });
    assert.deepEqual(await body(http.lastRequest()), { amount: '0.001' });
});

test('a charge is read into typed properties', async () => {
    const http = new MockFetch().json({ data: fixture('legacy_charge') });

    const charge = await client(http).charges.retrieve('k3v9x2m7q8wz');

    assert.equal(pathOf(http.lastRequest()), '/v1/charges/k3v9x2m7q8wz');
    assert.equal(charge.status, ChargeStatus.Paid);
    assert.equal(charge.isPaid(), true);
    assert.equal(charge.isOpen(), false);
    assert.equal(charge.paymentLink, 'p4n8r2t6y1ua');
    assert.equal(charge.paymentLinkTitle, null);
    assert.equal(charge.invoice, null);
    assert.equal(charge.invoiceNumber, null);
    assert.equal(charge.description, 'Pro plan, 1 year');
    assert.equal(charge.fiatAmount, '150.00');
    assert.equal(charge.fiatCurrency, 'EUR');
    assert.equal(charge.coupon, null);
    assert.equal(charge.discountAmount, null);
    assert.equal(charge.asset, 'BTC');
    assert.equal(charge.assetAmount, '0.0025');
    assert.equal(charge.receivedAmount, '0.0025');
    assert.equal(charge.remainingAmount, '0');
    assert.equal(charge.overpaid, false);
    assert.equal(charge.refundedAmount, '0.0005');
    assert.equal(charge.refunds.length, 1);
    assert.equal(charge.refunds[0]?.reason, 'Partial refund');
    assert.deepEqual(charge.refunds[0]?.createdAt, new Date('2026-09-21T14:30:00Z'));
    assert.equal(charge.exchangeRate, '60000');
    assert.equal(charge.depositAddress, 'bc1qxy2kgdygjrsqtzq2n0yrf2493p83kkfjhx0wlh');
    assert.equal(charge.networkSurcharge, null);
    assert.equal(charge.transactions.length, 1);
    assert.equal(charge.transactions[0]?.confirmations, 3);
    assert.equal(charge.transactions[0]?.requiredConfirmations, 2);
    assert.equal(charge.transactions[0]?.credited, true);
    assert.ok(charge.transactions[0]?.explorerUrl?.startsWith('https://mempool.space/tx/'));
    assert.deepEqual(charge.timeline.map((entry) => entry.event), ['charge.created', 'charge.payment_detected', 'charge.paid']);
    assert.deepEqual(charge.timeline[2]?.time, new Date('2026-09-20T10:05:41Z'));
    assert.equal(charge.customerEmail, 'ada@example.com');
    assert.equal(charge.customerName, 'Ada Lovelace');
    assert.equal(charge.customer.email, 'ada@example.com');
    assert.equal(charge.customer.name, 'Ada Lovelace');
    assert.equal(charge.customer.businessName, 'Analytical Engines Ltd');
    assert.equal(charge.customer.taxId, 'DE123456789');
    assert.equal(charge.customer.address?.line1, '1 Infinite Loop');
    assert.equal(charge.customer.address?.line2, null);
    assert.equal(charge.customer.address?.city, 'Austin');
    assert.equal(charge.customer.address?.postalCode, '78701');
    assert.equal(charge.customer.address?.state, 'TX');
    assert.equal(charge.customer.address?.country, 'US');
    assert.equal(charge.customer.ipAddress, '203.0.113.7');
    assert.equal(charge.customer.ipCountry, 'GB');
    assert.equal(charge.customer.ipAsn, 2856);
    assert.equal(charge.customer.ipNetwork, 'British Telecommunications PLC');
    assert.ok(charge.customer.userAgent?.startsWith('Mozilla/5.0 (Macintosh;'));
    assert.equal(charge.customer.reference, 'cus_1042');
    assert.equal(charge.customer.phone, '+44 20 7946 0958');
    assert.equal(charge.customer.country, 'GB');
    assert.deepEqual(charge.customer.metadata, { orders: 7, verified: true });
    assert.deepEqual(charge.customFields, [
        { label: 'Company', value: 'Analytical Engines Ltd', type: 'text' },
        { label: 'Newsletter', value: 'yes', type: 'checkbox' },
    ]);
    assert.deepEqual(charge.metadata, { order_id: '1042' });
    assert.equal(charge.checkoutUrl, 'https://velirapay.com/c/k3v9x2m7q8wz');
    assert.equal(charge.receiptUrl, 'https://velirapay.com/c/k3v9x2m7q8wz/receipt');
    assert.deepEqual(charge.expiresAt, new Date('2026-09-20T10:25:00Z'));
    assert.deepEqual(charge.paidAt, new Date('2026-09-20T10:05:41Z'));
    assert.equal(charge.acceptedAt, null);
    assert.deepEqual(charge.createdAt, new Date('2026-09-20T09:55:00Z'));
});

test('the charges the API answers with are typed with their checkout page', async () => {
    const http = new MockFetch()
        .json({ data: fixture('legacy_charge') }, 201)
        .json({ data: fixture('legacy_charge') })
        .json(listResponse([fixture('legacy_charge')]));
    const velirapay = client(http);

    const created: string = (await velirapay.charges.create({ asset: 'BTC', amount: '150.00', currency: 'EUR' })).checkoutUrl;
    const retrieved: string = (await velirapay.charges.retrieve('k3v9x2m7q8wz')).checkoutUrl;
    const listed: string | undefined = (await velirapay.charges.list()).data[0]?.checkoutUrl;

    assert.equal(created, 'https://velirapay.com/c/k3v9x2m7q8wz');
    assert.equal(retrieved, 'https://velirapay.com/c/k3v9x2m7q8wz');
    assert.equal(listed, 'https://velirapay.com/c/k3v9x2m7q8wz');
});

test("a charge's refunds carry their credit note and whether the chain showed them landing", () => {
    const refund = {
        ...(fixture('legacy_charge')['refunds'] as Record<string, unknown>[])[0],
        number: 'CN-0001',
        fiat_amount: '30.00',
        credit_note_url: 'https://velirapay.com/c/k3v9x2m7q8wz/credit-notes/CN-0001',
        confirmed_on_chain_at: '2026-09-21T14:41:07.000000Z',
    };
    const recorded = new Charge({ ...fixture('legacy_charge'), refunds: [refund, { ...refund, number: 'CN-0002', confirmed_on_chain_at: null }] });
    const older = new Charge(fixture('legacy_charge')).refunds[0];

    assert.equal(recorded.refunds[0]?.number, 'CN-0001');
    assert.equal(recorded.refunds[0]?.fiatAmount, '30.00');
    assert.equal(recorded.refunds[0]?.creditNoteUrl, 'https://velirapay.com/c/k3v9x2m7q8wz/credit-notes/CN-0001');
    assert.deepEqual(recorded.refunds[0]?.confirmedOnChainAt, new Date('2026-09-21T14:41:07Z'));
    assert.equal(recorded.refunds[1]?.number, 'CN-0002');
    assert.equal(recorded.refunds[1]?.confirmedOnChainAt, null);
    assert.equal(older?.amount, '0.0005');
    assert.equal(older?.number, null);
    assert.equal(older?.fiatAmount, null);
    assert.equal(older?.creditNoteUrl, null);
    assert.equal(older?.confirmedOnChainAt, null);
});

test('a charge with a network surcharge says so', () => {
    const tron = new Charge({ ...fixture('legacy_charge'), asset: 'USDT_TRON', asset_amount: '52.50', network_surcharge: '2.50' });

    assert.equal(tron.networkSurcharge, '2.50');
});

test('a charge whose customer pays the processing fee says how much it adds, and one that leaves it out reads as the merchant paying', () => {
    const surcharged = new Charge({ ...fixture('legacy_charge'), asset_amount: '0.0025063', processing_surcharge: '0.0000063', processing_fee_paid_by: 'customer' });
    const older = new Charge(fixture('legacy_charge'));

    assert.equal(surcharged.processingSurcharge, '0.0000063');
    assert.equal(surcharged.processingFeePaidBy, FeePayer.Customer);
    assert.equal(surcharged.fiatAmount, '150.00');
    assert.equal(older.processingSurcharge, null);
    assert.equal(older.processingFeePaidBy, FeePayer.Merchant);
});

test('who pays the processing fee is sent with a new charge, null included', async () => {
    const http = new MockFetch().json({ data: fixture('legacy_charge') }, 201).json({ data: fixture('legacy_charge') }, 201);
    const velirapay = client(http);

    await velirapay.charges.create({ asset: 'BTC', amount: '150.00', currency: 'EUR', processing_fee_paid_by: FeePayer.Customer });
    assert.equal(((await body(http.lastRequest())) as Record<string, unknown>)['processing_fee_paid_by'], 'customer');

    await velirapay.charges.create({ asset: 'BTC', payment_link: 'p4n8r2t6y1ua', processing_fee_paid_by: null });
    assert.deepEqual(await body(http.lastRequest()), { asset: 'BTC', payment_link: 'p4n8r2t6y1ua', processing_fee_paid_by: null });
});

test('a charge quoted again in the coin that arrived keeps its first quote, beside its processing terms', async () => {
    const http = new MockFetch().json({
        data: {
            ...fixture('legacy_charge'),
            status: 'expired',
            fiat_amount: '10.99',
            fiat_currency: 'USD',
            asset: 'USDT_TRON',
            asset_amount: '13.49',
            network_surcharge: '2.50',
            exchange_rate: '1',
            processing_terms: { percent: '1.75', max_forwarding_percent: 10 },
            switched_from: { asset: 'TRX', asset_amount: '36.633334', exchange_rate: '0.3', switched_at: '2026-11-14T12:05:49.000000Z' },
        },
    });

    const charge = await client(http).charges.retrieve('k3v9x2m7q8wz');

    assert.equal(charge.asset, Asset.USDT_TRON);
    assert.equal(charge.assetAmount, '13.49');
    assert.equal(charge.exchangeRate, '1');
    assert.equal(charge.fiatAmount, '10.99');
    assert.deepEqual(charge.processingTerms, { percent: '1.75', maxForwardingPercent: 10 });
    assert.deepEqual(charge.switchedFrom, { asset: Asset.TRX, assetAmount: '36.633334', exchangeRate: '0.3', switchedAt: new Date('2026-11-14T12:05:49Z') });
});

test('a charge without processing terms or a first quote reads both as null', () => {
    const absent = new Charge(fixture('legacy_charge'));
    const empty = new Charge({ ...fixture('legacy_charge'), processing_terms: null, switched_from: null });
    const undated = new Charge({ ...fixture('legacy_charge'), switched_from: { asset: 'TRX', asset_amount: '36.633334', exchange_rate: '0.3', switched_at: null } });

    assert.equal(absent.processingTerms, null);
    assert.equal(absent.switchedFrom, null);
    assert.equal(empty.processingTerms, null);
    assert.equal(empty.switchedFrom, null);
    assert.equal(undated.switchedFrom?.asset, 'TRX');
    assert.equal(undated.switchedFrom?.switchedAt, null);
});

test("the customer's details are sent with a new charge", async () => {
    const http = new MockFetch().json({ data: fixture('legacy_charge') }, 201);
    const customer = { email: 'ada@example.com', ip_address: '203.0.113.7', user_agent: 'Mozilla/5.0', reference: 'cus_1042', country: 'GB', metadata: { orders: 7 } };

    await client(http).charges.create({ asset: 'BTC', amount: '150.00', currency: 'EUR', customer });

    assert.deepEqual((await body(http.lastRequest()) as Record<string, unknown>)['customer'], customer);
});

test("the customer's business name, tax ID and billing address are sent with a new charge, and null ones read as null", async () => {
    const http = new MockFetch().json({ data: fixture('legacy_charge') }, 201);
    const customer = {
        email: 'ada@example.com',
        business_name: 'Analytical Engines Ltd',
        tax_id: 'DE123456789',
        address: { line1: '1 Infinite Loop', city: 'Austin', postal_code: '78701', state: 'TX', country: 'US' },
    };

    await client(http).charges.create({ asset: 'BTC', amount: '150.00', currency: 'EUR', customer });

    assert.deepEqual((await body(http.lastRequest()) as Record<string, unknown>)['customer'], customer);

    const { address: _address, ...bare } = fixture('legacy_charge')['customer'] as Record<string, unknown>;
    const plain = new Charge({ ...fixture('legacy_charge'), customer: { ...bare, business_name: null, tax_id: null, address: null } });

    assert.equal(plain.customer.businessName, null);
    assert.equal(plain.customer.taxId, null);
    assert.equal(plain.customer.address, null);
});

test('a coupon is applied to a new charge', async () => {
    const http = new MockFetch().json({ data: { ...fixture('legacy_charge'), fiat_amount: '135.00', coupon: 'SPRING10', discount_amount: '15.00' } }, 201);

    const charge = await client(http).charges.create({ payment_link: 'p4n8r2t6y1ua', asset: 'BTC', coupon: 'spring10' });

    assert.equal((await body(http.lastRequest()) as Record<string, unknown>)['coupon'], 'spring10');
    assert.equal(charge.fiatAmount, '135.00');
    assert.equal(charge.coupon, 'SPRING10');
    assert.equal(charge.discountAmount, '15.00');
});

test('a charge sent without a customer object takes it from the older fields', async () => {
    const { customer: _customer, ...attributes } = fixture('legacy_charge');
    const http = new MockFetch().json({ data: attributes });

    const charge = await client(http).charges.retrieve('k3v9x2m7q8wz');

    assert.equal(charge.customer.email, 'ada@example.com');
    assert.equal(charge.customer.name, 'Ada Lovelace');
    assert.equal(charge.customer.ipAddress, null);
    assert.equal(charge.customer.businessName, null);
    assert.equal(charge.customer.taxId, null);
    assert.equal(charge.customer.address, null);
    assert.deepEqual(charge.customer.metadata, {});
    assert.equal(new Charge({ customer_email: 'ada@example.com' }).customer.email, 'ada@example.com');
});

test("a customer sent without the IP address's country and network reads them as null", async () => {
    const { ip_country: _country, ip_asn: _asn, ip_network: _network, ...customer } = fixture('legacy_charge')['customer'] as Record<string, unknown>;
    const http = new MockFetch().json({ data: { ...fixture('legacy_charge'), customer } });

    const charge = await client(http).charges.retrieve('k3v9x2m7q8wz');

    assert.equal(charge.customer.ipAddress, '203.0.113.7');
    assert.equal(charge.customer.ipCountry, null);
    assert.equal(charge.customer.ipAsn, null);
    assert.equal(charge.customer.ipNetwork, null);
});

test('attributes the library does not know are kept', async () => {
    const attributes = { ...fixture('legacy_charge'), status: 'refunding', network_fee: '0.00001' };
    const http = new MockFetch().json({ data: attributes });

    const charge = await client(http).charges.retrieve('k3v9x2m7q8wz');

    assert.equal(charge.status, 'refunding');
    assert.equal(charge.isPaid(), false);
    assert.equal(charge.get('network_fee'), '0.00001');
    assert.equal(charge.get('nothing'), undefined);
    assert.deepEqual(charge.toJSON(), attributes);
    assert.equal(JSON.stringify(charge), JSON.stringify(attributes));
});

test('editing exported fields leaves the original charge intact', async () => {
    const http = new MockFetch().json({ data: fixture('legacy_charge') });
    const charge = await client(http).charges.retrieve('k3v9x2m7q8wz');

    const exported = charge.toJSON();
    delete exported['id'];
    const metadata = charge.get('metadata') as Record<string, unknown>;
    metadata['order_id'] = 'updated';

    assert.equal(charge.get('id'), charge.id);
    assert.deepEqual(charge.metadata, { order_id: '1042' });
    assert.deepEqual(charge.toJSON(), fixture('legacy_charge'));
});

test('ids are escaped into paths', async () => {
    const http = new MockFetch().json({ data: fixture('legacy_charge') });

    await client(http).charges.retrieve('k3v 9x?#\\');

    assert.equal(pathOf(http.lastRequest()), '/v1/charges/k3v%209x%3F%23%5C');
});

test('an id holding a slash is refused, since it would reach another endpoint', async () => {
    const http = new MockFetch();

    for (const id of ['k3v9x2m7q8wz/refund-requests/r5t8', '../account', 'k3v9x2m7q8wz/']) {
        await assert.rejects(client(http).charges.cancel(id), { name: 'InvalidArgumentError', message: `The id in /v1/charges/{id}/cancel cannot be "${id}".` });
    }

    assert.equal(http.requests.length, 0);
});

test('an empty id is refused before a request is sent', async () => {
    const http = new MockFetch();

    await assert.rejects(client(http).charges.cancel(''), (error: unknown) => error instanceof InvalidArgumentError && error.message === 'The id in /v1/charges/{id}/cancel cannot be empty.');
    await assert.rejects(client(http).charges.retrieve(' '), InvalidArgumentError);
    assert.equal(http.requests.length, 0);
});

test('a blank idempotency key is refused before a charge is created', async () => {
    const http = new MockFetch();

    await assert.rejects(client(http).charges.create({ asset: Asset.BTC, amount: '150.00', currency: 'EUR' }, { idempotencyKey: '   ' }), InvalidArgumentError);
    assert.equal(http.requests.length, 0);
});

test('an id that a URL would read as a directory is refused', async () => {
    const http = new MockFetch();

    await assert.rejects(client(http).charges.retrieve('..'), { name: 'InvalidArgumentError', message: 'The id in /v1/charges/{id} cannot be "..".' });
    await assert.rejects(client(http).webhookEndpoints.retryDelivery('12', '.'), InvalidArgumentError);
    assert.equal(http.requests.length, 0);
});

test('charges are listed with filters', async () => {
    const http = new MockFetch().json(listResponse([fixture('legacy_charge')], { currentPage: 2, lastPage: 3, perPage: 1, total: 3 }));

    const page = await client(http).charges.list({
        status: ChargeStatus.Paid,
        payment_link: 'p4n8r2t6y1ua',
        created_from: new Date('2026-10-01T00:00:00Z'),
        page: 2,
        per_page: 1,
    });

    assert.equal(pathOf(http.lastRequest()), '/v1/charges');
    assert.deepEqual(queryOf(http.lastRequest()), { status: 'paid', payment_link: 'p4n8r2t6y1ua', created_from: '2026-10-01T00:00:00.000Z', page: '2', per_page: '1' });
    assert.equal(page.data.length, 1);
    assert.ok(page.data[0] instanceof Charge);
    assert.equal(page.currentPage, 2);
    assert.equal(page.lastPage, 3);
    assert.equal(page.perPage, 1);
    assert.equal(page.total, 3);
    assert.equal(page.hasMore(), true);
});

test('a charge is canceled', async () => {
    const http = new MockFetch().json({ data: { ...fixture('legacy_charge'), status: 'canceled' } });

    const charge = await client(http).charges.cancel('k3v9x2m7q8wz', { idempotencyKey: 'cancel-1' });

    const request = http.lastRequest();
    assert.equal(request.method, 'POST');
    assert.equal(pathOf(request), '/v1/charges/k3v9x2m7q8wz/cancel');
    assert.equal(await request.text(), '');
    assert.equal(request.headers.has('Content-Type'), false);
    assert.equal(request.headers.get('Idempotency-Key'), 'cancel-1');
    assert.equal(charge.isCanceled(), true);
});

test('amounts given as numbers are sent as decimal strings, without an exponent', async () => {
    const http = new MockFetch().json({ data: fixture('legacy_charge') }, 201).json({ data: fixture('legacy_charge') }, 201).json({ data: fixture('legacy_charge') }).json({ data: fixture('legacy_charge') }, 201);
    const velirapay = client(http);

    await velirapay.charges.create({ asset: 'BTC', amount: 49.9, currency: 'EUR', metadata: { order_id: 1042, weight: 0.0000005 } });

    assert.equal(await http.lastRequest().text(), '{"asset":"BTC","amount":"49.9","currency":"EUR","metadata":{"order_id":1042,"weight":5e-7}}');

    await velirapay.charges.recordRefund('k3v9x2m7q8wz', { amount: 0.0000005, reason: 'Dust' });

    assert.deepEqual(await body(http.lastRequest()), { amount: '0.0000005', reason: 'Dust' });

    await velirapay.charges.simulate('k3v9x2m7q8wz', { amount: 1.5e21 });

    assert.deepEqual(await body(http.lastRequest()), { amount: '1500000000000000000000' });

    await velirapay.request('POST', '/v1/charges', { asset: 'BTC', amount: 0.0000005 });

    assert.equal(await http.lastRequest().text(), '{"asset":"BTC","amount":5e-7}');
});

test('amounts given as numbers are rounded to 14 significant digits, as the API read them', async () => {
    const http = new MockFetch().json({ data: fixture('legacy_charge') }, 201).json({ data: fixture('legacy_charge') }, 201).json({ data: fixture('legacy_charge') }, 201).json({ data: fixture('legacy_charge') }, 201).json({ data: fixture('legacy_charge') }, 201);
    const velirapay = client(http);

    await velirapay.charges.create({ asset: 'BTC', amount: 0.1 + 0.2, currency: 'EUR' });

    assert.deepEqual(await body(http.lastRequest()), { asset: 'BTC', amount: '0.3', currency: 'EUR' });

    await velirapay.charges.create({ asset: 'BTC', amount: 49.9 * 1.2, currency: 'EUR' });

    assert.deepEqual(await body(http.lastRequest()), { asset: 'BTC', amount: '59.88', currency: 'EUR' });

    await velirapay.charges.recordRefund('k3v9x2m7q8wz', { amount: 0.1 + 0.2 });

    assert.deepEqual(await body(http.lastRequest()), { amount: '0.3' });

    await velirapay.charges.recordRefund('k3v9x2m7q8wz', { amount: 0.1 * 3 * 0.0001 });

    assert.deepEqual(await body(http.lastRequest()), { amount: '0.00003' });

    await velirapay.charges.create({ asset: 'BTC', amount: 123456789012345, currency: 'EUR' });

    assert.deepEqual(await body(http.lastRequest()), { asset: 'BTC', amount: '123456789012345', currency: 'EUR' });
});

test('large prices keep the cents that rounding to 14 significant digits would lose', async () => {
    const http = new MockFetch().json({ data: fixture('legacy_charge') }, 201).json({ data: fixture('legacy_charge') }, 201);
    const velirapay = client(http);

    await velirapay.charges.create({ asset: 'BTC', amount: 1234567890123.45, currency: 'EUR' });
    assert.deepEqual(await body(http.lastRequest()), { asset: 'BTC', amount: '1234567890123.45', currency: 'EUR' });

    await velirapay.charges.create({ asset: 'BTC', amount: 99999999999999.9, currency: 'EUR' });
    assert.deepEqual(await body(http.lastRequest()), { asset: 'BTC', amount: '99999999999999.9', currency: 'EUR' });
});

test('an amount with a fraction and too many digits to round is refused before anything is sent', async () => {
    const http = new MockFetch();

    await assert.rejects(client(http).charges.create({ asset: 'BTC', amount: 123456789012345.6, currency: 'EUR' }), { name: 'InvalidArgumentError', message: /pass it as a string/ });
    assert.equal(http.requests.length, 0);
});

test('an amount that is not a finite number is refused before anything is sent', async () => {
    const http = new MockFetch();

    await assert.rejects(client(http).charges.recordRefund('k3v9x2m7q8wz', { amount: Number.NaN }), { name: 'InvalidArgumentError', message: /amount/ });
    await assert.rejects(client(http).charges.create({ asset: 'BTC', amount: Number.POSITIVE_INFINITY, currency: 'EUR' }), InvalidArgumentError);
    assert.equal(http.requests.length, 0);
});

test('a refund is recorded', async () => {
    const http = new MockFetch().json({ data: fixture('legacy_charge') }, 201);

    await client(http).charges.recordRefund('k3v9x2m7q8wz', { amount: '0.0005', txid: 'c1f0e2d3', reason: 'Partial refund' });

    const request = http.lastRequest();
    assert.equal(request.method, 'POST');
    assert.equal(pathOf(request), '/v1/charges/k3v9x2m7q8wz/refunds');
    assert.deepEqual(await body(request), { amount: '0.0005', txid: 'c1f0e2d3', reason: 'Partial refund' });
});
