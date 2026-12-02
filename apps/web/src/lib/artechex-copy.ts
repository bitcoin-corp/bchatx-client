import type { DoorViewer, PrivateDoorFacts } from '@/lib/private-room-door-rules';

export const CERTIFICATE_TITLE_LINE =
    "Holding the certificate doesn't by itself transfer ownership of the work. Title passes under the sale agreement.";

export const PAYMENT_LINE = 'The buyer pays the seller directly from their own wallet.';

export const FINGERPRINT_LINE = "A seal puts the document's fingerprint and the signer's handle and name on Bitcoin. The document itself stays in the room.";

export const ARTECHEX_COPY = {
    connectWallet: 'Connect wallet',
    connectIntro: 'Connect your wallet to open your rooms. Each work has its own private room, open only to the people invited to it.',
    connectBusy: 'Waiting for your wallet…',
    connectHelp: 'Your wallet asks you to approve a sign-in message. Nothing is paid and nothing is sent.',
    noWallet: 'No wallet found in this browser. Open this page in your wallet app, or install a wallet that supports BRC-100, then try again.',
    roomsTitle: 'Your rooms',
    roomsEmpty: "No rooms yet. Start one with New Room, or open one you're invited to.",
    roomsChip: 'Rooms',
    roomsChipHint: 'Your rooms',
    roomsChipEmpty: 'No rooms here yet.',
    dmsEmpty: 'No direct messages yet.',
    pickRoom: 'Choose a room to see its records and conversation.',
    assistant: 'ArtechEx assistant',
    collectionRegister: 'Collection register',
    privacy: 'Privacy',
} as const;

export const ARTECHEX_CONSENT = {
    before: 'By connecting you agree to the ',
    terms: 'Terms',
    between: ' and the ',
    privacy: 'Privacy notice',
    after: '',
} as const;
export const ARTECHEX_CONSENT_LINE = `${ARTECHEX_CONSENT.before}${ARTECHEX_CONSENT.terms}${ARTECHEX_CONSENT.between}${ARTECHEX_CONSENT.privacy}${ARTECHEX_CONSENT.after}`;

export const ARTECHEX_VERIFY_COPY = {
    statusFull: 'Record checked',
    statusSealOnly: 'Sealed · not yet confirmed',
    statusPartial: 'Partly checked',
    statusNone: 'Could not be checked',
    signer: 'Signed by',
    sealed: 'Sealed',
    chainTitle: 'How this record was sealed',
    step1: { label: 'Fingerprint before sealing', sublabel: 'The document’s fingerprint when it was signed' },
    step2: { label: 'Sealed on Bitcoin', sublabel: 'The transaction that holds that fingerprint' },
    step3: { label: 'Fingerprint of the final document', sublabel: 'The fingerprint of the document as it is now held' },
    step4: { label: 'Confirmed on Bitcoin', sublabel: 'The transaction that ties the final document to the seal' },
    summaryFull: 'This record matches its fingerprint on Bitcoin',
    summaryFullDetail: 'Both fingerprints are on Bitcoin, and the confirmation ties the final document back to the seal. Change one word and it no longer matches.',
    summaryPartial: 'Sealed on Bitcoin; the confirmation is not there yet, or does not match',
    summaryNone: 'This record could not be checked on Bitcoin',
    howToTitle: 'Check it yourself',
    howTo: [
        'Get the document from the person who shared this link.',
        'Work out its fingerprint (SHA-256). On a Mac or Linux:',
        'It should match the fingerprint of the final document above.',
        'Open the two transactions above to see both fingerprints on Bitcoin.',
        'The confirmation names the final fingerprint and the seal, so the two belong together.',
    ],
} as const;

export const ARTECHEX_IDENTITY_COPY = {
    title: 'ID check',
    lede: 'Some agreements ask each party to confirm who they are before signing: a loan to a museum, a consignment, a sale. You check your ID once, and the people in your rooms can see that you have.',
    howTitle: 'How it works',
    how: [
        'Check your ID once with Veriff (passport and a selfie). It takes about three minutes. Your photo ID stays with Veriff.',
        'You get a certificate that says your ID has been checked, the country of your document and the date. It does not contain your photo or your document.',
        'When a room asks for it, the other parties see that your ID was checked. They never see your documents.',
        'You can withdraw it at any time.',
    ],
    noCert: 'You haven’t checked your ID yet. Some agreements ask for it before they can be signed.',
    noWallet: 'Your account has no wallet linked yet. Connect your wallet, then come back to check your ID.',
    upgrade: 'Check my ID with Veriff',
    private: 'Your certificate is private. Another party can see it only after you allow it, naming what they may see and until when.',
} as const;

export const ARTECHEX_ROOM_WELCOME = {
    label: 'Set up this room',
    intro: 'Hi, I’m the ArtechEx assistant.',
    nameEyebrow: 'New room',
    nameTitle: 'What do you want to call this room?',
    namePlaceholder: 'e.g. Untitled, 2019',
    nameHint: 'Most rooms are named after the work. You can change it later.',
    nameSave: 'Continue',
    nameSaving: 'Saving…',
    nameSkip: 'Not now',
    nameError: 'Could not save the name',
    readyEyebrow: 'Your room',
    readyLine: 'Invite the people involved, add the work’s papers and have each one signed on the phone.',
    papersTitle: 'A room can hold',
    papers: ['Certificate of authenticity', 'Provenance', 'Condition report', 'Loan agreement', 'Consignment', 'Sale agreement', 'Exhibition history'],
    invite: 'Invite someone',
    upload: 'Add a document',
    ask: 'Ask the assistant',
    dismiss: 'Hide this card',
} as const;

export const ARTECHEX_POWERED_BY = 'Powered by bChatX';

export type ArtechexWelcomeStep = 'name' | 'ready';
export function artechexWelcomeStep(input: { isOwner: boolean; named: boolean }): ArtechexWelcomeStep {
    return input.isOwner && !input.named ? 'name' : 'ready';
}

export const ARTECHEX_ROOM_OPENING = 'Hi, I’m the ArtechEx assistant. What do you want to do here?';

export const FAMILY_ROOM_OPENING = "Hi, I'm **b**, bChatX's assistant. What do you want to do here?";

export function artechexListMessage<M extends { body?: string | null }>(m: M | null | undefined): M | null | undefined {
    if (!m || (m.body || '').trim() !== FAMILY_ROOM_OPENING) return m;
    return { ...m, body: ARTECHEX_ROOM_OPENING };
}

export function artechexAssistantWording(text: string): string {
    return String(text)
        .replace(/\bAsk b\b/g, 'Ask the ArtechEx assistant')
        .replace(/\bask b\b/g, 'ask the ArtechEx assistant')
        .replace(/^b drafted a (contract\.|counter\b)/, 'The ArtechEx assistant drafted a $1')
        .replace(/^b could not draft\b/, 'The ArtechEx assistant could not draft');
}

export interface ArtechexDoorCopy {
    badge: string;
    line: string;
    primary: string | null;
}

export function artechexDoorCopy(f: Pick<PrivateDoorFacts, 'invited'>, viewer: DoorViewer): ArtechexDoorCopy {
    const badge = 'Private room · by invitation';
    if (viewer.kind === 'member') return { badge, line: 'You’re a member of this room.', primary: 'Open this room' };
    if (viewer.kind === 'not_member') {
        return f.invited
            ? { badge, line: 'You have an invitation to this room.', primary: 'Accept the invitation' }
            : { badge, line: 'This room is open only to the people invited to it. Ask a member of the room to invite you.', primary: null };
    }
    return {
        badge,
        line: f.invited ? 'You have an invitation to this room. Connect your wallet to accept it.' : 'This room is open only to the people invited to it. Connect your wallet to check.',
        primary: null,
    };
}

export function allArtechexCopy(): string[] {
    const viewers: DoorViewer[] = [{ kind: 'signed_out' }, { kind: 'member', handle: 'x' }, { kind: 'not_member', handle: 'x' }];
    const door = viewers.flatMap((v) => [true, false].map((invited) => artechexDoorCopy({ invited }, v)))
        .flatMap((c) => [c.badge, c.line, c.primary ?? '']);
    const v = ARTECHEX_VERIFY_COPY;
    const verify = [
        v.statusFull, v.statusSealOnly, v.statusPartial, v.statusNone, v.signer, v.sealed, v.chainTitle,
        ...[v.step1, v.step2, v.step3, v.step4].flatMap((x) => [x.label, x.sublabel]),
        v.summaryFull, v.summaryFullDetail, v.summaryPartial, v.summaryNone, v.howToTitle, ...v.howTo,
    ];
    const id = ARTECHEX_IDENTITY_COPY;
    const identity = [id.title, id.lede, id.howTitle, ...id.how, id.noCert, id.noWallet, id.upgrade, id.private];
    const w = ARTECHEX_ROOM_WELCOME;
    const welcome = [...(Object.values(w) as readonly unknown[]).filter((x): x is string => typeof x === 'string'), ...w.papers, ARTECHEX_ROOM_OPENING];
    return [CERTIFICATE_TITLE_LINE, PAYMENT_LINE, FINGERPRINT_LINE, ARTECHEX_CONSENT_LINE, ...Object.values(ARTECHEX_COPY), ...door, ...verify, ...identity, ...welcome];
}

export function artechexSigninError(message: string): string {
    const m = String(message || '').trim();
    if (!m) return ARTECHEX_COPY.noWallet;
    return m
        .replace(/\bbWalletX\b|\bbWallet\b/gi, 'your wallet')
        .replace(/\bbChatX\b|\bbChat\b/gi, 'the rooms')
        .replace(/\bBit-?Sign\b/gi, 'the Service')
        .replace(/bitcoinchat\.online|bchatx\.com|bwalletx\.com/gi, 'our service');
}
