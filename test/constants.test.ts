import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as velirapay from '../src/index.ts';
import { AccountType, ActivityAction, AddressNetwork, Asset, CheckoutAppearance, CheckoutLocale, Currency, FeePayer, MemberRole, PlanName, QuestionType, RefundRequestStatus, WebhookDeliveryStatus } from '../src/index.ts';

test('the value sets the API uses have constants, in its order', () => {
    assert.deepEqual(Object.values(Currency), ['USD', 'EUR', 'GBP', 'CAD', 'AUD', 'CHF', 'TRY']);
    assert.deepEqual(Object.values(MemberRole), ['owner', 'admin', 'finance', 'support', 'viewer']);
    assert.deepEqual(Object.values(Asset), [
        'BTC', 'LTC', 'DOGE', 'BCH', 'ZEC', 'ETH', 'XMR', 'SOL', 'BNB', 'TRX', 'USDT', 'USDC', 'USDT_TRON', 'USDC_BASE', 'USDC_POLYGON', 'USDT_BSC', 'USDC_BSC',
        'USDT_POLYGON', 'USDT_ARBITRUM', 'USDC_ARBITRUM', 'ETH_BASE', 'ETH_ARBITRUM', 'POL', 'USDT_SOLANA', 'USDC_SOLANA',
    ]);
    assert.deepEqual(Object.values(AddressNetwork), ['bitcoin', 'litecoin', 'dogecoin', 'bitcoincash', 'zcash', 'evm', 'bsc', 'base', 'arbitrum', 'polygon', 'tron', 'monero', 'solana']);
    assert.deepEqual(Object.values(CheckoutAppearance), ['auto', 'light', 'dark']);
    assert.deepEqual(Object.values(FeePayer), ['merchant', 'customer']);
    assert.deepEqual(Object.values(WebhookDeliveryStatus), ['pending', 'succeeded', 'failed']);
    assert.deepEqual(Object.values(PlanName), ['free', 'pro']);
    assert.deepEqual(Object.values(AccountType), ['personal', 'organization']);
    assert.deepEqual(Object.values(CheckoutLocale), ['en', 'fr', 'de', 'es', 'tr', 'pt', 'ru', 'ar']);
    assert.deepEqual(Object.values(QuestionType), ['text', 'textarea', 'number', 'email', 'phone', 'url', 'date', 'select', 'checkbox', 'country']);
    assert.deepEqual(Object.values(RefundRequestStatus), ['awaiting_address', 'awaiting_transfer', 'confirming', 'refunded', 'canceled', 'expired']);
    assert.equal(Object.values(ActivityAction).length, 69);
    assert.equal(ActivityAction.SecondFactorRequirementChanged, 'team.second_factor_requirement_changed');
    assert.equal(ActivityAction.SocialAccountDisconnected, 'auth.social_disconnected');
    assert.equal(ActivityAction.TeamCreated, 'team.created');
    assert.equal(ActivityAction.TeamDeleted, 'team.deleted');
    assert.equal(ActivityAction.AccountDeleted, 'auth.account_deleted');
    assert.equal(ActivityAction.RecoveryCodesRegenerated, 'auth.recovery_codes_regenerated');
    assert.equal(ActivityAction.RecoveryCodeUsed, 'auth.recovery_code_used');
    assert.equal(ActivityAction.DataExported, 'data.exported');
    assert.equal(ActivityAction.PersonalDataExported, 'auth.data_exported');
    assert.equal(ActivityAction.BrowserSignedOut, 'auth.browser_signed_out');
    assert.equal(ActivityAction.EmailChangeUndone, 'auth.email_change_undone');
    assert.equal(ActivityAction.ClaudeLinked, 'claude.linked');
    assert.equal(ActivityAction.ClaudeUnlinked, 'claude.unlinked');
    assert.equal(ActivityAction.RefundRequested, 'refund.requested');
    assert.equal(ActivityAction.RefundCanceled, 'refund.canceled');
    assert.equal(ActivityAction.RefundHashReleased, 'refund.hash_released');
});

test('every constant is frozen', () => {
    const constants = Object.entries(velirapay).filter(([name, value]) => typeof value === 'object' && value !== null && /^[A-Z]/.test(name));

    assert.ok(constants.length >= 21);

    for (const [name, value] of constants) {
        assert.ok(Object.isFrozen(value), `${name} is frozen`);
    }

    assert.throws(() => {
        (Currency as Record<string, string>)['USD'] = 'EUR';
    }, TypeError);
});
