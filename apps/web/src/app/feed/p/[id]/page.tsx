import PostThread from '@/components/feed/PostThread';

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ tw?: string; reply?: string }> };

const twOf = (v?: string) => { const n = Number(v); return Number.isSafeInteger(n) && n > 0 ? n : null; };

/** One post and its thread. The thread is fetched in the browser from /api/feed/post/[id]. */
export default async function PostPage({ params, searchParams }: Props) {
    const [{ id }, sp] = await Promise.all([params, searchParams]);
    return <PostThread id={id.toLowerCase()} tw={twOf(sp.tw)} initial={null} focusReply={sp.reply === '1'} />;
}
