'use client';

import { createContext, useContext } from 'react';

const ExchangeAllowedContext = createContext<boolean>(false);

export function RegionProvider({ exchangeOk, children }: { exchangeOk: boolean; children: React.ReactNode }) {
    return <ExchangeAllowedContext.Provider value={exchangeOk}>{children}</ExchangeAllowedContext.Provider>;
}

export function useExchangeAllowed(): boolean {
    return useContext(ExchangeAllowedContext);
}
