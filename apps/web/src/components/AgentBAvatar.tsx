import BMark from '@/components/BMark';

export default function AgentBAvatar({ size = 44, title }: { size?: number; title?: string }) {
    return (
        <span
            className="grid shrink-0 place-items-center rounded-full border border-amber-300/25 bg-gradient-to-br from-zinc-800 to-zinc-950 text-amber-200 shadow-[0_0_10px_rgba(251,191,36,0.18)]"
            style={{ width: size, height: size }}
            data-agent-b-avatar=""
        >
            <BMark size={Math.round(size * 0.54)} title={title} />
        </span>
    );
}
