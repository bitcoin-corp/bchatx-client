import { mediaFromText, type LinkEmbed } from './media';

export function firstCardUrl(textOrLinks: string | LinkEmbed[]): string | null {
    const links = typeof textOrLinks === 'string' ? mediaFromText(textOrLinks).links : textOrLinks;
    const l = links.find((x) => x.kind === 'link' && /^https?:\/\//i.test(x.url));
    return l ? l.url : null;
}
