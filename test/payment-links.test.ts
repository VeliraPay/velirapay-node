import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Asset, FeePayer, PaymentLink, PricingType, QuestionType } from '../src/index.ts';
import { body, client, fixture, listResponse, MockFetch, pathOf, queryOf } from './support.ts';

test('a payment link is created with its dates sent as ISO 8601', async () => {
    const http = new MockFetch().json({ data: fixture('payment_link') }, 201);

    const link = await client(http).paymentLinks.create({
        title: 'Tip jar',
        pricing_type: PricingType.Open,
        currency: 'USD',
        suggested_amounts: ['5.00', '10.00', '25.00'],
        accepted_assets: [Asset.BTC, 'ETH'],
        custom_fields: [{ label: 'Message', required: false }],
        expires_at: new Date('2026-12-31T23:59:59Z'),
    });

    const request = http.lastRequest();
    assert.equal(request.method, 'POST');
    assert.equal(pathOf(request), '/v1/payment-links');
    assert.deepEqual(await body(request), {
        title: 'Tip jar',
        pricing_type: 'open',
        currency: 'USD',
        suggested_amounts: ['5.00', '10.00', '25.00'],
        accepted_assets: ['BTC', 'ETH'],
        custom_fields: [{ label: 'Message', required: false }],
        expires_at: '2026-12-31T23:59:59.000Z',
    });
    assert.equal(link.id, 'p4n8r2t6y1ua');
});

test("a payment link's amounts given as numbers are sent as decimal strings", async () => {
    const http = new MockFetch().json({ data: fixture('payment_link') }, 201).json({ data: fixture('payment_link') });
    const velirapay = client(http);

    await velirapay.paymentLinks.create({ title: 'Tip jar', pricing_type: PricingType.Open, currency: 'USD', suggested_amounts: [5, 10.5, 0.07 * 100, '25.00'], min_amount: 1, max_amount: null, max_payments: 100 });

    assert.deepEqual(await body(http.lastRequest()), { title: 'Tip jar', pricing_type: 'open', currency: 'USD', suggested_amounts: ['5', '10.5', '7', '25.00'], min_amount: '1', max_amount: null, max_payments: 100 });

    await velirapay.paymentLinks.update('p4n8r2t6y1ua', { pricing_type: PricingType.Fixed, amount: 150 });

    assert.deepEqual(await body(http.lastRequest()), { pricing_type: 'fixed', amount: '150' });
});

test('typed questions are sent with their settings', async () => {
    const http = new MockFetch().json({ data: fixture('payment_link') }, 201).json({ data: fixture('payment_link') });
    const velirapay = client(http);

    await velirapay.paymentLinks.create({
        title: 'Tip jar',
        pricing_type: PricingType.Open,
        currency: 'USD',
        custom_fields: [
            { label: 'Plan', type: QuestionType.Select, required: true, options: ['Monthly', 'Yearly'] },
            { label: 'Order number', type: 'text', pattern: 'ORD-[0-9]{6}', pattern_hint: 'Write it as ORD-123456.' },
            { label: 'Message' },
        ],
    });

    assert.deepEqual((await body(http.lastRequest()) as Record<string, unknown>)['custom_fields'], [
        { label: 'Plan', type: 'select', required: true, options: ['Monthly', 'Yearly'] },
        { label: 'Order number', type: 'text', pattern: 'ORD-[0-9]{6}', pattern_hint: 'Write it as ORD-123456.' },
        { label: 'Message' },
    ]);

    await velirapay.paymentLinks.update('p4n8r2t6y1ua', { custom_fields: [{ label: 'Seats', type: QuestionType.Number, min: '1', max: '20' }] });

    assert.deepEqual(await body(http.lastRequest()), { custom_fields: [{ label: 'Seats', type: 'number', min: '1', max: '20' }] });
});

test('reusing a payment link question preserves its pattern hint unless explicitly cleared', async () => {
    const question = { label: 'Order', type: 'text', required: true, placeholder: null, help: null, options: null, min: null, max: null, pattern: 'ORD-[0-9]{6}', pattern_hint: 'Write it as ORD-123456.' };
    const data = { ...fixture('payment_link'), custom_fields: [question] };
    const http = new MockFetch().json({ data }).json({ data }).json({ data }, 201);
    const links = client(http).paymentLinks;
    const link = await links.retrieve('p4n8r2t6y1ua');

    await links.update(link.id, { custom_fields: link.customFields });
    assert.deepEqual(await body(http.lastRequest()), { custom_fields: [question] });

    const copy = { title: 'Copy', pricing_type: link.pricingType, currency: link.currency };
    await links.create({ ...copy, custom_fields: link.customFields.map((field) => ({ ...field, pattern_hint: null })) });
    assert.deepEqual(await body(http.lastRequest()), { ...copy, custom_fields: [{ ...question, pattern_hint: null }] });
    assert.equal(link.customFields[0]?.patternHint, question.pattern_hint);
});

test('a question saved before types reads as short text', async () => {
    const http = new MockFetch().json({ data: { ...fixture('payment_link'), custom_fields: [{ label: 'Message', required: false }] } });

    const link = await client(http).paymentLinks.retrieve('p4n8r2t6y1ua');

    assert.deepEqual(link.customFields, [{ label: 'Message', type: 'text', required: false, placeholder: null, help: null, options: null, min: null, max: null, pattern: null, patternHint: null }]);
});

test('a payment link is read into typed properties', async () => {
    const http = new MockFetch().json({ data: fixture('payment_link') });

    const link = await client(http).paymentLinks.retrieve('p4n8r2t6y1ua');

    assert.equal(pathOf(http.lastRequest()), '/v1/payment-links/p4n8r2t6y1ua');
    assert.equal(link.title, 'Tip jar');
    assert.equal(link.description, 'Support the project.');
    assert.equal(link.pricingType, PricingType.Open);
    assert.equal(link.hasFixedAmount(), false);
    assert.equal(link.amount, null);
    assert.deepEqual(link.suggestedAmounts, ['5.00', '10.00', '25.00']);
    assert.equal(link.minAmount, '1.00');
    assert.equal(link.maxAmount, '500.00');
    assert.equal(link.acceptedAssets, null);
    assert.equal(link.isActive(), true);
    assert.equal(link.successUrl, 'https://example.com/thanks');
    assert.equal(link.collectName, true);
    assert.equal(link.requireEmail, false);
    assert.equal(link.collectBillingDetails, true);
    assert.deepEqual(link.customFields, [
        { label: 'Message', type: 'textarea', required: false, placeholder: 'Say something nice', help: null, options: null, min: null, max: '500', pattern: null, patternHint: null },
        { label: 'Plan', type: 'select', required: true, placeholder: null, help: 'You can change it later.', options: ['Monthly', 'Yearly'], min: null, max: null, pattern: null, patternHint: null },
    ]);
    assert.equal(link.successMessage, 'Thank you!');
    assert.equal(link.expiresAt, null);
    assert.equal(link.maxPayments, 100);
    assert.equal(link.acceptingPayments, true);
    assert.equal(link.viewsCount, 12);
    assert.equal(link.checkoutUrl, 'https://velirapay.com/pay/p4n8r2t6y1ua');
    assert.deepEqual(link.updatedAt, new Date('2026-09-02T08:30:00Z'));
});

test('a payment link is updated, with null sent as is', async () => {
    const http = new MockFetch().json({ data: { ...fixture('payment_link'), title: 'Coffee' } });

    const link = await client(http).paymentLinks.update('p4n8r2t6y1ua', { title: 'Coffee', accepted_assets: null });

    const request = http.lastRequest();
    assert.equal(request.method, 'PATCH');
    assert.equal(pathOf(request), '/v1/payment-links/p4n8r2t6y1ua');
    assert.deepEqual(await body(request), { title: 'Coffee', accepted_assets: null });
    assert.equal(link.title, 'Coffee');
});

test('a payment link asks for billing details when told to, and reads false without them', async () => {
    const http = new MockFetch().json({ data: fixture('payment_link') }, 201).json({ data: fixture('payment_link') });
    const velirapay = client(http);

    await velirapay.paymentLinks.create({ title: 'Pro plan', pricing_type: PricingType.Fixed, currency: 'USD', amount: '10.00', collect_billing_details: true });
    assert.equal(((await body(http.lastRequest())) as Record<string, unknown>)['collect_billing_details'], true);

    await velirapay.paymentLinks.update('p4n8r2t6y1ua', { collect_billing_details: false });
    assert.deepEqual(await body(http.lastRequest()), { collect_billing_details: false });

    const { collect_billing_details: _collect, ...older } = fixture('payment_link');
    assert.equal(new PaymentLink(older).collectBillingDetails, false);
});

test('a payment link says who pays the processing fee, sends it, and clears it back to the account default with null', async () => {
    const http = new MockFetch().json({ data: { ...fixture('payment_link'), processing_fee_paid_by: 'customer' } }, 201).json({ data: fixture('payment_link') });
    const velirapay = client(http);

    const link = await velirapay.paymentLinks.create({ title: 'Pro plan', pricing_type: PricingType.Fixed, currency: 'USD', amount: '10.00', processing_fee_paid_by: FeePayer.Customer });
    assert.equal(((await body(http.lastRequest())) as Record<string, unknown>)['processing_fee_paid_by'], 'customer');
    assert.equal(link.processingFeePaidBy, FeePayer.Customer);

    const cleared = await velirapay.paymentLinks.update('p4n8r2t6y1ua', { processing_fee_paid_by: null });
    assert.deepEqual(await body(http.lastRequest()), { processing_fee_paid_by: null });
    assert.equal(cleared.processingFeePaidBy, null);
});

test('a payment link is archived and restored', async () => {
    const http = new MockFetch().json({ data: { ...fixture('payment_link'), status: 'archived' } }).json({ data: fixture('payment_link') });
    const velirapay = client(http);

    const archived = await velirapay.paymentLinks.archive('p4n8r2t6y1ua');

    assert.equal(http.lastRequest().method, 'POST');
    assert.equal(pathOf(http.lastRequest()), '/v1/payment-links/p4n8r2t6y1ua/archive');
    assert.equal(archived.isArchived(), true);

    const restored = await velirapay.paymentLinks.restore('p4n8r2t6y1ua');

    assert.equal(http.lastRequest().method, 'DELETE');
    assert.equal(pathOf(http.lastRequest()), '/v1/payment-links/p4n8r2t6y1ua/archive');
    assert.equal(restored.isActive(), true);
});

test('payment links are listed', async () => {
    const http = new MockFetch().json(listResponse([fixture('payment_link')]));

    const page = await client(http).paymentLinks.list({ per_page: 10 });

    assert.deepEqual(queryOf(http.lastRequest()), { per_page: '10' });
    assert.ok(page.data[0] instanceof PaymentLink);
});
