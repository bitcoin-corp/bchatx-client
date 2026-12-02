import { redirect } from 'next/navigation';

type Props = { params: Promise<{ path: string[] }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

/**
 * Any path this client does not have (a profile, a Space, the full chat, settings) is part of bChatX
 * itself, so send the reader to the same path there. The destination host is always the configured
 * bChatX origin, never one taken from the request.
 */
export default async function ElsewhereOnBchatx({ params, searchParams }: Props) {
    const [{ path }, sp] = await Promise.all([params, searchParams]);
    const origin = process.env.NEXT_PUBLIC_BCHATX_ORIGIN || 'https://www.bchatx.com';
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(sp)) for (const one of Array.isArray(v) ? v : v == null ? [] : [v]) q.append(k, one);
    const qs = q.toString();
    redirect(`${origin}/${path.map(encodeURIComponent).join('/')}${qs ? `?${qs}` : ''}`);
}
