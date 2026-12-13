import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { test } from 'node:test';
import {
    Account,
    Activity,
    ApiKey,
    Charge,
    Coupon,
    Event,
    Invitation,
    Invoice,
    Member,
    Overview,
    PaymentLink,
    Payout,
    PayoutAddress,
    PayoutSummary,
    RefundRequest,
    SupportedAsset,
    WebhookDelivery,
    WebhookEndpoint,
    WebhookEvent,
    type Attributes,
} from '../src/index.ts';
import { fixture } from './support.ts';

/** The fields no typed property stands for: the name of the object, which its class gives, and the challenge, which challenge() reads. */
const UNTYPED = ['object', 'data.challenge'];

/** The models a client of the library gets each file of fixtures/contract as, a copy of what the server's tests/Contract/corpus holds; any other file is a webhook delivery. */
const MODELS: Record<string, (document: Attributes) => object> = {
    account: (document) => new Account(part(document, 'data'), part(document, 'meta')),
    overview: (document) => new Overview(part(document, 'data'), part(document, 'meta')),
    activity: (document) => new Activity(document),
    api_key: (document) => new ApiKey(document),
    asset: (document) => new SupportedAsset(document),
    charge: (document) => new Charge(document),
    charge_created: (document) => new Charge(document),
    coupon: (document) => new Coupon(document),
    event: (document) => new Event(document),
    invitation: (document) => new Invitation(document),
    invoice: (document) => new Invoice(document),
    member: (document) => new Member(document),
    payment_link: (document) => new PaymentLink(document),
    payout: (document) => new Payout(document),
    payout_address: (document) => new PayoutAddress(document),
    payout_summary: (document) => new PayoutSummary(document),
    refund_request: (document) => new RefundRequest(document),
    webhook_delivery: (document) => new WebhookDelivery(document),
    webhook_endpoint: (document) => new WebhookEndpoint(part(document, 'data'), part(document, 'meta')),
};

/** Read a corpus file through its model. */
function read(name: string, document: Attributes): object {
    return (MODELS[name] ?? ((delivery: Attributes) => WebhookEvent.fromPayload(JSON.stringify(delivery))))(document);
}

/** The data or the meta of an answer. */
function part(document: Attributes, key: string): Attributes {
    const value = document[key];

    return typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Attributes) : {};
}

/** What a model's properties hold, at any depth, as text two readings can be compared by. */
function typed(value: unknown): unknown {
    if (value instanceof Date) {
        return value.getTime();
    }

    if (Array.isArray(value)) {
        return value.map(typed);
    }

    if (typeof value === 'object' && value !== null) {
        return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, typed(item)]));
    }

    return value;
}

/** The path of every field that holds a value, null, or an empty list or object. */
function leaves(value: unknown, path: (string | number)[] = []): (string | number)[][] {
    if (Array.isArray(value) && value.length > 0) {
        return value.flatMap((item, index) => leaves(item, [...path, index]));
    }

    if (typeof value === 'object' && value !== null && Object.keys(value).length > 0) {
        return Object.entries(value).flatMap(([key, item]) => leaves(item, [...path, key]));
    }

    return [path];
}

/** The value of one field. */
function at(document: Attributes, path: (string | number)[]): unknown {
    return path.reduce<unknown>((value, key) => (value as Record<string | number, unknown>)[key], document);
}

/** Values of the same kind as a field's, which a model reading it cannot mistake for the field's own: for null or an empty list or object, one of every kind. */
function others(value: unknown): unknown[] {
    if (value === null) {
        return ['text', '2027-01-01T00:00:00Z', '1.5', 7, true, { key: 'text' }, ['text']];
    }

    if (typeof value === 'object') {
        return [[{}], ['text'], ['1.5'], { key: 'text' }];
    }

    if (typeof value === 'boolean') {
        return [!value];
    }

    if (typeof value === 'number') {
        return [value + 1];
    }

    if (typeof value !== 'string') {
        return [];
    }

    if (/^\d{4}-\d{2}-\d{2}/.test(value)) {
        return [String(Number(value.slice(0, 4)) + 1) + value.slice(4)];
    }

    return [/^-?\d+(\.\d+)?$/.test(value) ? value.replace(/^(-?)/, '$11') : `${value}x`];
}

/** A copy of the document with one field given another value. */
function changed(document: Attributes, path: (string | number)[], other: unknown): Attributes {
    const copy = structuredClone(document);
    const parent = at(copy, path.slice(0, -1)) as Record<string | number, unknown>;

    parent[path.at(-1) as string | number] = other;

    return copy;
}

test('a created charge reports that its payment request was queued', () => {
    const charge = new Charge(fixture('contract/charge_created'));

    assert.equal(charge.paymentRequestQueued, true);
});

for (const file of readdirSync(new URL('./fixtures/contract/', import.meta.url)).filter((name) => name.endsWith('.json')).sort()) {
    const name = file.slice(0, -'.json'.length);

    test(`every field of ${file} reaches a typed property`, () => {
        const document = fixture(`contract/${name}`);
        const before = JSON.stringify(typed(read(name, document)));
        const unread = leaves(document)
            .filter((path) => !UNTYPED.includes(String(path.at(-1))) && !UNTYPED.includes(path.join('.')))
            .filter((path) => others(at(document, path)).every((other) => JSON.stringify(typed(read(name, changed(document, path, other)))) === before))
            .map((path) => path.join('.'));

        assert.deepEqual(unread, [], `${file} has fields no typed property reads.`);
    });
}
