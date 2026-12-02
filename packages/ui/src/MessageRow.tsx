import type { PublicRoomMessage } from '@bchatx/feed';
import { clockTime, linkParts, nameColor, safeImageUrl } from './format.ts';

function Avatar({ handle, url }: { handle: string; url: string | null }) {
    const src = safeImageUrl(url);
    if (src) {
        // eslint-disable-next-line @next/next/no-img-element
        return <img src={src} alt="" width={32} height={32} loading="lazy" referrerPolicy="no-referrer" className="h-8 w-8 shrink-0 rounded-full bg-zinc-800 object-cover" />;
    }
    return (
        <span aria-hidden className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-zinc-800 text-xs font-semibold" style={{ color: nameColor(handle) }}>
            {(handle[0] || '?').toUpperCase()}
        </span>
    );
}

/** One message: avatar, name, time and text. `first` = first of a run by the same author (shows the name). */
export function MessageRow({ message, first, replyTo }: { message: PublicRoomMessage; first: boolean; replyTo?: PublicRoomMessage | null }) {
    const { author } = message;
    const agent = message.kind === 'agent';
    return (
        <div id={`m-${message.id}`} className={`flex min-w-0 items-end gap-2 ${first ? 'mt-3.5' : 'mt-0.5'} max-w-[90%] sm:max-w-[min(80%,42rem)]`}>
            <span className={first ? '' : 'invisible'}><Avatar handle={author.handle} url={author.avatarUrl} /></span>
            <div className="min-w-0">
                {first ? (
                    <div className="mb-0.5 flex items-baseline gap-2 text-xs">
                        <span className="font-semibold" style={{ color: nameColor(author.handle) }}>{author.display || `$${author.handle}`}</span>
                        {author.display ? <span className="text-white/40">${author.handle}</span> : null}
                        {agent ? <span className="rounded bg-amber-400/20 px-1 text-[10px] uppercase tracking-wide text-amber-300">agent</span> : null}
                    </div>
                ) : null}
                <div className={`min-w-0 rounded-[20px] ${first ? '' : 'rounded-tl-[6px]'} rounded-bl-[4px] border px-3.5 py-2 text-[15px] leading-[1.5] whitespace-pre-wrap break-words ${agent ? 'border-amber-300/30 bg-amber-300/10 text-amber-50' : 'border-white/10 bg-zinc-900 text-white'}`}>
                    {replyTo ? (
                        <a href={`#m-${replyTo.id}`} className="mb-1 block overflow-hidden text-ellipsis whitespace-nowrap border-l-2 border-white/20 pl-2 text-xs text-white/50">
                            {replyTo.author.display || `$${replyTo.author.handle}`}: {replyTo.text}
                        </a>
                    ) : null}
                    {linkParts(message.text).map((p, i) => p.href
                        ? <a key={i} href={p.href} target="_blank" rel="noopener noreferrer nofollow ugc" className="text-sky-300 underline underline-offset-2 break-all">{p.text}</a>
                        : <span key={i}>{p.text}</span>)}
                    <span className="ml-2 align-bottom text-[11px] text-white/40">
                        {clockTime(message.createdAt)}{message.edited ? ' · edited' : ''}
                    </span>
                </div>
            </div>
        </div>
    );
}
