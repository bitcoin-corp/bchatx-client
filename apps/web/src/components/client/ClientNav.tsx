import Link from 'next/link';
import BchatxLogo from '@/components/BchatxLogo';

/** The top bar of this client: the feed, public rooms, and a link to bChatX itself. */
export default function ClientNav() {
    const origin = process.env.NEXT_PUBLIC_BCHATX_ORIGIN || 'https://www.bchatx.com';
    return (
        <header className="fixed inset-x-0 top-0 z-50 border-b border-white/10 bg-[var(--app-bg)]/90 pt-[env(safe-area-inset-top)] backdrop-blur">
            <nav className="mx-auto flex h-[var(--app-nav-h)] max-w-5xl items-center gap-4 px-4 text-sm">
                <Link href="/feed" className="flex items-center gap-2 font-semibold" aria-label="Feed">
                    <BchatxLogo />
                </Link>
                <Link href="/feed" className="text-white/70 hover:text-white">Feed</Link>
                <Link href="/room" className="text-white/70 hover:text-white">Rooms</Link>
                <a href={origin} className="ml-auto rounded-full border border-white/15 px-3 py-1 text-white/80 hover:text-white" rel="noopener">
                    Open bChatX
                </a>
            </nav>
        </header>
    );
}
