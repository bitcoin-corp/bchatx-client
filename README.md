# bChatX client

An open-source web client for [bChatX](https://www.bchatx.com). It shows the public bChatX
feed (bChat, Treechat, Twetch and other Bitcoin SV social apps) and lets you read public
bChatX rooms. It talks to the bChatX server's public API; it has no server or database of
its own.

## What is in this repository

| Path | What it is |
|------|------------|
| `apps/web` | A Next.js app: the feed (`/feed`), single posts with their threads (`/feed/p/<txid>`) and public rooms (`/room/<TICKER>`). |
| `packages/feed` | `@bchatx/feed`: a small typed client for the public feed and public room APIs. No dependencies; works in the browser and in Node. |
| `packages/ui` | `@bchatx/ui`: React components for a public room (`PublicRoom`, `MessageRow`), styled with Tailwind CSS. |

The packages are not on npm yet. Use them from this workspace.

## Run it

You need Node.js 20 or newer and [pnpm](https://pnpm.io) 10.

```sh
pnpm install
pnpm dev          # http://localhost:3000
```

For a production build:

```sh
pnpm build
pnpm start
```

By default the client uses `https://www.bchatx.com`. To point it at another bChatX server,
copy `.env.example` to `apps/web/.env.local` and set `BCHATX_API_BASE`.

Run the package tests and type checks with:

```sh
pnpm test
pnpm typecheck
```

## How it talks to bChatX

The browser only ever calls this app. The app forwards the bChatX API paths it uses
(`/api/feed/...`, `/api/public/...` and a few others, listed in
`apps/web/src/app/api/[...path]/route.ts`) to `BCHATX_API_BASE`, server to server. That means:

- No cross-origin requests from the browser, so it works wherever you host it.
- Other `/api` paths answer 404: a hosted copy is not a general relay into the bChatX API.
- No cookies are forwarded in either direction.
- API responses forwarded from bChatX are served with a sandboxing Content-Security-Policy.
- Paths this client does not have (profiles, Spaces, the full chat) redirect to the same path
  on bChatX.
- If you host it for many people, they share one IP address as far as bChatX's rate limits
  are concerned.

`@bchatx/feed` can also call bChatX directly from a browser (`createBchatxClient({ baseUrl:
'https://www.bchatx.com' })`). bChatX currently allows that from `http://localhost` pages
only; other sites must use a proxy like this one.

## What works, and what does not

- **Works without an account:** reading the feed and its source tabs, opening posts and
  threads, filtering, muting and hiding posts on this device, and reading rooms that bChatX
  has opened to the public.
- **Rooms:** most bChatX rooms need a bChatX sign-in to read. The public room API only
  answers for rooms bChatX has opened to public reading; any other room shows a link to open
  it on bChatX.
- **Signing in:** not available in this client. bChatX's wallet sign-in is bound to the site
  you sign in on, and its session cookie belongs to bChatX's own domain, so a separately
  hosted client cannot sign in yet. Account features (likes recorded on bChatX, your
  holdings, paid posts, mutes kept on the server) need you to use bChatX itself.
- **Wallets:** this client holds no private keys. Anything that signs or pays goes through a
  BRC-100 wallet such as [bWalletX](https://bwalletx.com).

## Licence

The code is licensed under the Open BSV License version 4 (see `LICENSE`). In short: you may
use, copy, change and share it, but only on the Bitcoin SV blockchains.

Third-party packages keep their own licences; see `NOTICE` and `THIRD_PARTY_LICENSES`.
The bChatX name and logos are not covered by the licence; see `TRADEMARKS.md`.
