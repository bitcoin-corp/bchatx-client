export function bwalletLoginMessage(opts: { origin: string; nonce: string; expiresAt: string }): string {
    const host = new URL(opts.origin).host;
    return [
        `Sign in to ${host} with bWallet`,
        '',
        'This proves you hold this wallet. It does not spend anything.',
        '',
        `Origin: ${opts.origin}`,
        `Nonce: ${opts.nonce}`,
        `Expires: ${opts.expiresAt}`,
    ].join('\n');
}
