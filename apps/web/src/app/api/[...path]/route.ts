import { NextRequest, NextResponse } from 'next/server';
import { apiBase } from '@/lib/server/api-base';

/**
 * Forwards the bChatX API calls this client makes to BCHATX_API_BASE, server to server, so the
 * browser never makes a cross-origin request.
 *
 * - Only the API areas this client uses are forwarded (ALLOWED); anything else is a 404, so a
 *   hosted copy is not a general relay into the bChatX API.
 * - No cookies or credentials are forwarded either way. Set-Cookie from bChatX is dropped: a
 *   bChatX session belongs to bChatX's own domain.
 * - Responses are served from this origin, so they carry a sandboxing CSP: an HTML or SVG file
 *   opened directly cannot run script as this site. <img>, <video> and fetch() are unaffected.
 */
export const dynamic = 'force-dynamic';

const ALLOWED = /^(?:(?:feed|public|bavatar|og|tweet-video)\/.+|bitsign\/(?:auth|me|spaces|space-pages|unfurl|report)(?:\/.*)?)$/;
const SANDBOX = "sandbox; default-src 'none'; img-src 'self' data: https:; media-src 'self' https:; style-src 'unsafe-inline'";
const REQUEST_HEADERS = ['accept', 'accept-language', 'content-type', 'if-none-match', 'if-modified-since', 'range'];
const RESPONSE_HEADERS = ['content-type', 'cache-control', 'etag', 'last-modified', 'retry-after', 'content-range', 'accept-ranges', 'location'];
const MAX_BODY = 1_000_000;
const TIMEOUT_MS = 25_000;

const BASE = apiBase();

async function forward(req: NextRequest, { params }: { params: Promise<{ path: string[] }> }): Promise<Response> {
    const { path } = await params;
    const rel = path.map(encodeURIComponent).join('/');
    if (path.some((p) => p === '..' || p === '.' || p === '') || !ALLOWED.test(rel)) {
        return NextResponse.json({ error: 'not_found' }, { status: 404, headers: { 'Content-Security-Policy': SANDBOX } });
    }

    const headers = new Headers();
    for (const h of REQUEST_HEADERS) {
        const v = req.headers.get(h);
        if (v) headers.set(h, v);
    }

    let body: ArrayBuffer | undefined;
    if (req.method !== 'GET' && req.method !== 'HEAD') {
        const len = Number(req.headers.get('content-length') || 0);
        if (len > MAX_BODY) return NextResponse.json({ error: 'too_large' }, { status: 413 });
        body = await req.arrayBuffer();
        if (body.byteLength > MAX_BODY) return NextResponse.json({ error: 'too_large' }, { status: 413 });
    }

    let upstream: Response;
    try {
        upstream = await fetch(`${BASE}/api/${rel}${req.nextUrl.search}`, {
            method: req.method,
            headers,
            body,
            redirect: 'manual',
            cache: 'no-store',
            signal: AbortSignal.timeout(TIMEOUT_MS),
        });
    } catch {
        return NextResponse.json({ error: 'upstream_unavailable' }, { status: 502, headers: { 'Content-Security-Policy': SANDBOX } });
    }

    const out = new Headers({ 'Content-Security-Policy': SANDBOX, 'X-Content-Type-Options': 'nosniff' });
    for (const h of RESPONSE_HEADERS) {
        const v = upstream.headers.get(h);
        if (v) out.set(h, v);
    }
    return new Response(req.method === 'HEAD' ? null : upstream.body, { status: upstream.status, headers: out });
}

export { forward as GET, forward as HEAD, forward as POST, forward as PUT, forward as PATCH, forward as DELETE };
