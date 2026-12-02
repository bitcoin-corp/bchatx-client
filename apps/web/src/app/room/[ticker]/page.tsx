import { PublicRoom } from '@bchatx/ui';

type Props = { params: Promise<{ ticker: string }> };

export async function generateMetadata({ params }: Props) {
    const { ticker } = await params;
    return { title: `$${ticker.toUpperCase()} — bChatX client` };
}

/**
 * A room, read through bChatX's public read API (/api/public/rooms/<ticker>/messages).
 * Only rooms bChatX has opened to public reading answer; every other room needs a bChatX sign-in.
 */
export default async function RoomPage({ params }: Props) {
    const { ticker } = await params;
    return (
        <PublicRoom
            ticker={ticker}
            apiBase=""
            bchatxOrigin={process.env.NEXT_PUBLIC_BCHATX_ORIGIN || 'https://www.bchatx.com'}
        />
    );
}
