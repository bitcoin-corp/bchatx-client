/** Why a reader reports a post. The server accepts these and maps anything else to 'other'. */
export const REPORT_REASONS = [
    'spam', 'harassment', 'hate', 'sexual', 'violence', 'self_harm', 'illegal', 'scam', 'impersonation', 'other',
] as const;
