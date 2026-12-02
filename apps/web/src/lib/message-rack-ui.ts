export const RACK_GOLD = '#F5B800';

export interface RackReaction {
    emoji: string;
    count: number;
    mine: boolean;
}

export function rackReactions(
    quick: readonly string[],
    reactions: ReadonlyArray<{ emoji: string; handles: readonly string[] }>,
    me: string | null | undefined,
): RackReaction[] {
    const by = new Map(reactions.map((r) => [r.emoji, r.handles]));
    const meKey = (me || '').replace(/^\$/, '').toLowerCase();
    return quick.map((emoji) => {
        const hs = by.get(emoji) ?? [];
        return { emoji, count: hs.length, mine: !!meKey && hs.some((h) => h.replace(/^\$/, '').toLowerCase() === meKey) };
    });
}

export const COPIED_MS = 1400;

const FOCUS = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5B800]/60 focus-visible:ring-offset-1 focus-visible:ring-offset-zinc-950';

export const RACK = {
    root: 'bx-rack relative z-20 mt-1.5 flex w-full min-w-[16rem] max-w-full flex-col gap-1 rounded-[18px] border border-white/[0.08] bg-gradient-to-b from-zinc-900/95 to-zinc-950/95 p-1.5 shadow-[0_10px_30px_-10px_rgba(0,0,0,0.7),inset_0_1px_0_rgba(255,255,255,0.04)] backdrop-blur-md sm:w-auto sm:min-w-0 sm:rounded-2xl sm:p-1',
    reactions: 'relative flex items-center justify-between gap-0.5 sm:justify-start',
    reaction: (mine: boolean) =>
        `relative grid h-9 w-9 shrink-0 place-items-center rounded-full text-[19px] leading-none transition-[transform,background-color,box-shadow] duration-150 ease-out hover:-translate-y-px hover:scale-110 hover:bg-white/[0.07] active:translate-y-0 active:scale-95 motion-reduce:transform-none sm:h-8 sm:w-8 sm:text-[17px] ${FOCUS} ${
            mine ? 'bg-[#F5B800]/15 shadow-[inset_0_0_0_1px_rgba(245,184,0,0.55)]' : ''
        }`,
    more: `grid h-9 w-9 shrink-0 place-items-center rounded-full border border-dashed border-white/15 text-zinc-400 transition-colors duration-150 hover:border-[#F5B800]/50 hover:text-[#F5B800] sm:h-8 sm:w-8 ${FOCUS}`,
    divider: 'mx-1 h-px shrink-0 bg-white/[0.07]',
    actions: 'grid grid-flow-col auto-cols-fr gap-0.5 sm:flex sm:items-center sm:gap-0.5',
    action: (active = false) =>
        `group/act relative flex min-w-0 flex-col items-center justify-center gap-1 rounded-xl px-1 py-1.5 text-[11px] font-medium leading-none transition-colors duration-150 ease-out sm:h-8 sm:flex-row sm:gap-1.5 sm:rounded-full sm:px-2.5 sm:py-0 sm:text-[12.5px] ${
            active ? 'text-[#F5B800]' : 'text-zinc-300'
        } hover:bg-white/[0.06] hover:text-[#F5B800] active:bg-[#F5B800]/10 ${FOCUS} min-h-[52px] sm:min-h-0`,
    actionIcon: 'h-[18px] w-[18px] shrink-0 sm:h-[15px] sm:w-[15px]',
    actionLabel: 'max-w-full truncate whitespace-nowrap',
    menu: 'absolute bottom-full right-0 z-40 mb-2 min-w-[12.5rem] origin-bottom-right rounded-2xl border border-white/[0.08] bg-zinc-950 p-1 shadow-[0_18px_40px_-12px_rgba(0,0,0,0.8)] backdrop-blur-md',
    menuItem: (tone: 'danger' | 'plain') =>
        `flex h-10 w-full items-center gap-2.5 rounded-xl px-3 text-left text-[13.5px] font-medium transition-colors duration-150 ${
            tone === 'danger' ? 'text-red-400 hover:bg-red-500/10 hover:text-red-300' : 'text-zinc-200 hover:bg-white/[0.06] hover:text-white'
        } focus-visible:outline-none focus-visible:bg-white/[0.06]`,
    copied: 'bx-rack mt-1.5 inline-flex items-center gap-1.5 rounded-full border border-[#F5B800]/30 bg-[#F5B800]/10 px-2.5 py-1 text-[12px] font-medium text-[#F5B800]',
    feedShare: (done: boolean) =>
        `inline-flex h-7 items-center gap-1.5 rounded-full px-2 text-[12px] font-medium transition-colors duration-150 ${
            done ? 'text-[#F5B800]' : 'text-zinc-500 hover:bg-white/[0.06] hover:text-[#F5B800]'
        } ${FOCUS}`,
} as const;
