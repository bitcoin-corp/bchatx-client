import BMark from '@/components/BMark';

export default function BchatxLogo({ size = 30, title = 'bChatX' }: { size?: number; title?: string }) {
    return (
        <span className="inline-flex shrink-0" style={{ color: 'var(--brand-logo-x, #F5B800)', lineHeight: 0 }}>
            <span data-bx-logo-b="" style={{ lineHeight: 0 }}><BMark size={size} title={title} /></span>
            <span data-bx-skin-logo="" aria-hidden style={{ width: size, height: size }} />
        </span>
    );
}
