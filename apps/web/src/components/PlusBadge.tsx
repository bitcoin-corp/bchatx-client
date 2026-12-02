'use client';

export default function PlusBadge({ className = '' }: { className?: string }) {
    return (
        <a href="/plus" onClick={(e) => e.stopPropagation()} title="bChatX Plus member" aria-label="bChatX Plus member"
            className={`shrink-0 rounded-full border border-amber-400/50 bg-amber-400/10 px-1.5 py-px text-[10px] font-semibold leading-4 text-amber-300 hover:bg-amber-400/20 ${className}`}>
            Plus
        </a>
    );
}
