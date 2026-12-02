'use client';
import { useSyncExternalStore } from 'react';

const noSubscribe = () => () => {};

export function useClientSnapshot<T>(getClientValue: () => T, serverValue: T): T {
    return useSyncExternalStore(noSubscribe, getClientValue, () => serverValue);
}

const yes = () => true;

export function useHydrated(): boolean {
    return useClientSnapshot(yes, false);
}

export function useStoredNumber(key: string, fallback: number, valid: (v: number) => boolean): number {
    return useClientSnapshot(() => {
        try {
            const v = Number(localStorage.getItem(key));
            return valid(v) ? v : fallback;
        } catch { return fallback; }
    }, fallback);
}
