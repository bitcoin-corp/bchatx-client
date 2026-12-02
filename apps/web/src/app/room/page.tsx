import RoomPicker from '@/components/client/RoomPicker';

export const metadata = { title: 'Rooms — bChatX client' };

/** Pick a room to read. Only rooms bChatX has opened to public reading will show messages. */
export default function RoomIndex() {
    return (
        <section className="mx-auto max-w-md px-4 py-10">
            <h1 className="text-lg font-semibold">Read a public room</h1>
            <p className="mt-2 text-sm text-white/60">
                Enter a room&apos;s ticker. Most bChatX rooms need a sign-in on bChatX; this client can read the ones bChatX has
                opened to the public.
            </p>
            <RoomPicker initial={process.env.NEXT_PUBLIC_DEFAULT_ROOM || ''} />
        </section>
    );
}
