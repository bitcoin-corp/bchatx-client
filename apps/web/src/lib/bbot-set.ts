import { dotBotBase, isDotBotHandle } from '@/lib/dot-bot-rules';

export type BBotShape = 'bubble' | 'coin' | 'block' | 'orbit' | 'tag';
export type BBotColour =
    | 'gold' | 'amber' | 'coral' | 'rose' | 'magenta' | 'iris' | 'azure'
    | 'sky' | 'teal' | 'mint' | 'lime' | 'steel' | 'obsidian' | 'pearl';
export type BBotMood = 'idle' | 'working' | 'typing' | 'done' | 'attention' | 'sleep';
export type BBotPalette = { main: string; dark: string; mid: string; light: string; ink: string };

export const BBOT_COLOURS: readonly { id: BBotColour; name: string; pal: BBotPalette }[] = [
    { id: 'gold', name: 'Gold', pal: { main: '#F5B800', dark: '#8A6400', mid: '#C99400', light: '#FFE27A', ink: '#0F1013' } },
    { id: 'amber', name: 'Amber', pal: { main: '#F59E0B', dark: '#92400E', mid: '#C27C0E', light: '#FCD9A0', ink: '#0F1013' } },
    { id: 'coral', name: 'Coral', pal: { main: '#FF7A59', dark: '#B23A1E', mid: '#D9583A', light: '#FFC9B8', ink: '#0F1013' } },
    { id: 'rose', name: 'Rose', pal: { main: '#FF5C8A', dark: '#A3184A', mid: '#D63A6A', light: '#FFC2D4', ink: '#0F1013' } },
    { id: 'magenta', name: 'Magenta', pal: { main: '#E44CE0', dark: '#8A1C87', mid: '#B734B3', light: '#F6C2F4', ink: '#0F1013' } },
    { id: 'iris', name: 'Iris', pal: { main: '#8B7CFF', dark: '#4B3BC4', mid: '#6A5AE0', light: '#D4CDFF', ink: '#0F1013' } },
    { id: 'azure', name: 'Azure', pal: { main: '#3D8BFF', dark: '#1D4FB8', mid: '#2C6BDB', light: '#B9D6FF', ink: '#0F1013' } },
    { id: 'sky', name: 'Sky', pal: { main: '#38C6F4', dark: '#0B6E95', mid: '#1E9DCB', light: '#B8ECFC', ink: '#0F1013' } },
    { id: 'teal', name: 'Teal', pal: { main: '#14B8A6', dark: '#0B6B61', mid: '#0F9184', light: '#A7EDE4', ink: '#0F1013' } },
    { id: 'mint', name: 'Mint', pal: { main: '#2FD58E', dark: '#0E7A4C', mid: '#1FA86E', light: '#B6F5D8', ink: '#0F1013' } },
    { id: 'lime', name: 'Lime', pal: { main: '#A8E03A', dark: '#56800E', mid: '#7FB022', light: '#E0F7B0', ink: '#0F1013' } },
    { id: 'steel', name: 'Steel', pal: { main: '#AEB6C2', dark: '#59626F', mid: '#858E9B', light: '#E8ECF1', ink: '#0F1013' } },
    { id: 'obsidian', name: 'Obsidian', pal: { main: '#23252B', dark: '#F5B800', mid: '#1A1B20', light: '#F5B800', ink: '#F5B800' } },
    { id: 'pearl', name: 'Pearl', pal: { main: '#F4F1E8', dark: '#8F8A7C', mid: '#D6D1C3', light: '#FFFFFF', ink: '#0F1013' } },
];

export const BBOT_SHAPES: readonly { id: BBotShape; name: string }[] = [
    { id: 'bubble', name: 'Bubble' },
    { id: 'coin', name: 'Coin' },
    { id: 'block', name: 'Block' },
    { id: 'orbit', name: 'Orbit' },
    { id: 'tag', name: 'Tag' },
];

export const BBOT_MOODS: readonly { id: BBotMood; name: string; says: string }[] = [
    { id: 'idle', name: 'Idle', says: 'Ready, waiting for a job' },
    { id: 'working', name: 'Working', says: 'On a job right now' },
    { id: 'typing', name: 'Typing', says: 'Writing to you' },
    { id: 'done', name: 'Done', says: 'Job finished' },
    { id: 'attention', name: 'Needs you', says: 'Waiting for your OK' },
    { id: 'sleep', name: 'Asleep', says: 'Paused until its next run' },
];

export const BOT_LOOK_DEFAULT: { shape: BBotShape; colour: BBotColour } = { shape: 'bubble', colour: 'gold' };

export const isBBotShape = (v: unknown): v is BBotShape => BBOT_SHAPES.some((s) => s.id === v);

export function bbotColourOf(v: string | null | undefined): BBotColour {
    const want = (v ?? '').trim().toLowerCase();
    return BBOT_COLOURS.find((c) => c.id === want || c.pal.main.toLowerCase() === want)?.id ?? 'gold';
}
export const bbotPalette = (v: string | null | undefined): BBotPalette =>
    BBOT_COLOURS.find((c) => c.id === bbotColourOf(v))!.pal;

export function botOwnerOf(handle: string | null | undefined, mark?: { owner?: string | null; bot?: boolean | null } | null): string | null {
    if (mark?.bot && mark.owner) return String(mark.owner).replace(/^[$@]/, '').toLowerCase();
    if (isDotBotHandle(handle)) return dotBotBase(handle);
    return null;
}

export const ownerInitial = (owner: string | null | undefined) => (String(owner ?? '').replace(/^[$@]/, '').trim()[0] ?? '?').toUpperCase();

export const botFaceLabel = (owner: string | null | undefined) => (owner ? `${String(owner).replace(/^[$@]/, '').toLowerCase()}'s bot` : 'A bot');
