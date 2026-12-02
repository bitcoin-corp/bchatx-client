import { Suspense } from 'react';
import FeedView from '@/components/feed/FeedView';

export const metadata = {
    title: 'Feed — bChatX client',
    description: 'The public Bitcoin social feed: bChat, Treechat, Twetch and more. No sign-in needed.',
};

/**
 * The public feed. FeedView loads its first page itself from /api/feed/timeline (proxied to bChatX).
 * The Suspense boundary is required: FeedView reads useSearchParams().
 */
export default function FeedPage() {
    return (
        <Suspense fallback={null}>
            <FeedView />
        </Suspense>
    );
}
