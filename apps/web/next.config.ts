import type { NextConfig } from 'next';

/**
 * Where the bChatX API lives. Every `/api/...` request the browser makes to this app is proxied
 * there by the rewrite below, so the extracted components keep their relative URLs and the
 * browser never makes a cross-origin call.
 *
 * Only https origins are accepted, plus http://localhost / http://127.0.0.1 for local servers.
 */
const DEFAULT_API_BASE = 'https://www.bchatx.com';

function apiBase(): string {
    const raw = (process.env.BCHATX_API_BASE || DEFAULT_API_BASE).trim().replace(/\/+$/, '');
    let u: URL;
    try { u = new URL(raw); } catch { throw new Error(`BCHATX_API_BASE is not a URL: ${raw}`); }
    const local = u.hostname === 'localhost' || u.hostname === '127.0.0.1';
    if (u.protocol !== 'https:' && !(local && u.protocol === 'http:')) {
        throw new Error('BCHATX_API_BASE must be https:// (or http://localhost for a local server)');
    }
    if (u.pathname !== '/' || u.search || u.hash) throw new Error('BCHATX_API_BASE must be an origin, with no path');
    return u.origin;
}

const API_BASE = apiBase();

/**
 * The bChatX API areas this client calls. Only these are proxied, so a hosted copy of the client is not
 * a general relay into the rest of the bChatX API.
 */
const PROXIED_API = '/api/:rest((?:feed|public|bavatar|og|tweet-video)/.*|bitsign/(?:auth|me|spaces|space-pages|unfurl|report)(?:/.*)?)';

/** Media the extracted components reference by path. They are served by bChatX, not copied here. */
const PROXIED_MEDIA = '/:asset((?:apps|artechex|brand|feed-sources|fwuit|images|rooms|skins|videos)/.*|bchat-[a-z-]+\\.(?:png|jpg|svg)|apple-touch-icon\\.png|icon\\.svg)';

const nextConfig: NextConfig = {
    reactStrictMode: true,
    poweredByHeader: false,
    transpilePackages: ['@bchatx/feed', '@bchatx/ui'],
    env: {
        // Public: the browser builds outbound links (sign in, join a room) with it.
        NEXT_PUBLIC_BCHATX_ORIGIN: (process.env.NEXT_PUBLIC_BCHATX_ORIGIN || API_BASE).replace(/\/+$/, ''),
    },
    turbopack: {
        /**
         * Browser bundles get empty objects for these Node built-ins. @xenova/transformers detects
         * Node by `Object.keys(fs).length === 0`, and @bsv/sdk falls back to its own pure-JS hashes
         * when `node:crypto` is empty (the crypto-browserify polyfill rejects the Uint8Array it passes).
         */
        resolveAlias: {
            fs: { browser: './src/lib/empty-module.js' },
            path: { browser: './src/lib/empty-module.js' },
            crypto: { browser: './src/lib/empty-module.js' },
            'node:crypto': { browser: './src/lib/empty-module.js' },
            'next/dist/compiled/crypto-browserify': { browser: './src/lib/empty-module.js' },
        },
    },
    images: { unoptimized: true },
    async rewrites() {
        return {
            beforeFiles: [],
            // afterFiles runs before dynamic routes, so the catch-all page never swallows these.
            afterFiles: [
                { source: PROXIED_API, destination: `${API_BASE}/api/:rest` },
                { source: PROXIED_MEDIA, destination: `${API_BASE}/:asset` },
            ],
            fallback: [],
        };
    },
    async headers() {
        /**
         * Proxied responses come from bChatX but are served from this origin. Sandbox them, so an HTML or
         * SVG file opened directly can never run script as this site. <img>, <video> and fetch() are unaffected.
         */
        const SANDBOX = "sandbox; default-src 'none'; img-src 'self' data: https:; media-src 'self' https:; style-src 'unsafe-inline'";
        // Later rules override earlier ones for the same header, so the general page rule comes first.
        return [{
            source: '/:path*',
            headers: [
                { key: 'Content-Security-Policy', value: "object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'" },
                { key: 'X-Content-Type-Options', value: 'nosniff' },
                { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
                { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
            ],
        }, {
            source: '/api/:path*',
            headers: [{ key: 'Content-Security-Policy', value: SANDBOX }],
        }, {
            source: PROXIED_MEDIA,
            headers: [{ key: 'Content-Security-Policy', value: SANDBOX }],
        }];
    },
};

export default nextConfig;
