import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BchatxApiError, canonicalTicker, createBchatxClient, mergeRoomMessages, normaliseBaseUrl } from './client.ts';

const fakeFetch = (status: number, body: unknown, seen: string[], headers: Record<string, string> = {}) =>
    (async (url: string | URL | Request, init?: RequestInit) => {
        seen.push(String(url));
        assert.equal(init?.credentials, 'omit');
        return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });
    }) as typeof fetch;

test('base URL: https and localhost only, bare origins', () => {
    assert.equal(normaliseBaseUrl(undefined), 'https://www.bchatx.com');
    assert.equal(normaliseBaseUrl('https://example.org/'), 'https://example.org');
    assert.equal(normaliseBaseUrl('http://localhost:3000'), 'http://localhost:3000');
    assert.equal(normaliseBaseUrl(''), '');
    assert.throws(() => normaliseBaseUrl('http://example.org'));
    assert.throws(() => normaliseBaseUrl('https://example.org/api'));
    assert.throws(() => normaliseBaseUrl('javascript:alert(1)'));
});

test('tickers are canonicalised or refused', () => {
    assert.equal(canonicalTicker('$scammers'), 'SCAMMERS');
    assert.equal(canonicalTicker('A_1'), 'A_1');
    assert.equal(canonicalTicker('../x'), null);
    assert.equal(canonicalTicker(''), null);
});

test('timeline and room URLs', async () => {
    const seen: string[] = [];
    const c = createBchatxClient({ baseUrl: 'https://api.test', fetch: fakeFetch(200, { posts: [], next: null }, seen) });
    await c.timeline({ source: 'twetch', cursor: 'abc' });
    await c.roomMessages('$lounge', { limit: 500, before: 'cur' });
    assert.deepEqual(seen, [
        'https://api.test/api/feed/timeline?source=twetch&cursor=abc',
        'https://api.test/api/public/rooms/LOUNGE/messages?limit=50&before=cur',
    ]);
    await assert.rejects(c.roomMessages('a/b'), TypeError);
    await assert.rejects(c.post('not-a-txid'), TypeError);
});

test('errors carry status, code and Retry-After', async () => {
    const c = createBchatxClient({ baseUrl: '', fetch: fakeFetch(429, { error: 'rate_limited' }, [], { 'retry-after': '30' }) });
    await assert.rejects(c.timeline(), (e: unknown) => e instanceof BchatxApiError && e.status === 429 && e.code === 'rate_limited' && e.retryAfter === 30);
});

test('merge by id, oldest first, later copy wins', () => {
    const a = { id: '1', author: { handle: 'a', display: null, avatarUrl: null }, text: 'one', createdAt: '2026-01-01T00:00:00Z', kind: 'text' as const };
    const b = { ...a, id: '2', createdAt: '2026-01-02T00:00:00Z', text: 'two' };
    const a2 = { ...a, text: 'one (edited)', edited: true as const };
    assert.deepEqual(mergeRoomMessages([b], [a, a2]).map((m) => m.text), ['one (edited)', 'two']);
});
