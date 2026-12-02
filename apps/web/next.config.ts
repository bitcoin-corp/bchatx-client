import type { NextConfig } from 'next';

import { apiBase } from './src/lib/server/api-base';

/**
 * Where the bChatX API lives. The browser only calls this app: /api/* is forwarded server-side by
 * src/app/api/[...path]/route.ts (allow-listed paths, no cookies, sandboxed responses), and the
 * static media paths below by a rewrite.
 */
const API_BASE = apiBase();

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
            afterFiles: [{ source: PROXIED_MEDIA, destination: `${API_BASE}/:asset` }],
            fallback: [],
        };
    },
    async headers() {
        /** Proxied media is served from this origin: sandbox it, as the API proxy route does. */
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
            source: PROXIED_MEDIA,
            headers: [{ key: 'Content-Security-Policy', value: SANDBOX }],
        }];
    },
};

export default nextConfig;
