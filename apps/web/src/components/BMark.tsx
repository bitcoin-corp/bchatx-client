export default function BMark({ size = 22, title }: { size?: number; title?: string }) {
    return (
        <svg
            width={size}
            height={size}
            viewBox="0 0 120 120"
            fill="currentColor"
            role={title ? 'img' : 'presentation'}
            aria-hidden={title ? undefined : true}
        >
            {title && <title>{title}</title>}
            <path
                d="M45 12 L45 76 L27 76 L27 30 Z
                   M60 39 a33 33 0 1 1 0 66 a33 33 0 1 1 0 -66 Z
                   M60 57 a15 15 0 1 0 0 30 a15 15 0 1 0 0 -30 Z"
            />
        </svg>
    );
}
