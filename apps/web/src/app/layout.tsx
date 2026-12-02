import type { Metadata, Viewport } from 'next';
import { Inter, Geist_Mono, Space_Grotesk } from 'next/font/google';
import { BrandProvider } from '@/components/BrandProvider';
import { RegionProvider } from '@/components/RegionProvider';
import { brandForHost, brandCssVars } from '@/lib/brand';
import { themeBootScript } from '@/lib/themes';
import ClientNav from '@/components/client/ClientNav';
import './globals.css';

const inter = Inter({ variable: '--font-sans', subsets: ['latin'] });
const display = Space_Grotesk({ variable: '--font-display', subsets: ['latin'], weight: ['500', '600', '700'] });
const geistMono = Geist_Mono({ variable: '--font-mono', subsets: ['latin'] });

/** This client always renders the bChatX brand; it is not host-aware like the hosted app. */
const brand = brandForHost('www.bchatx.com');

export const metadata: Metadata = {
    title: 'bChatX client',
    description: 'An open-source client for the bChatX public feed and public rooms.',
    icons: { icon: brand.icon, apple: brand.appleIcon },
    robots: { index: false, follow: false },
};

export const viewport: Viewport = {
    width: 'device-width',
    initialScale: 1,
    maximumScale: 5,
    themeColor: brand.themeColor,
    viewportFit: 'cover',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
    return (
        <html
            lang="en"
            suppressHydrationWarning
            data-brand={brand.id}
            style={brand.tokens ? (brandCssVars(brand.tokens) as React.CSSProperties) : undefined}
        >
            <head>
                {/* Applies the stored palette before first paint (no flash). Reads one localStorage key. */}
                <script dangerouslySetInnerHTML={{ __html: themeBootScript() }} />
            </head>
            <body className={`${inter.variable} ${geistMono.variable} ${display.variable} antialiased bg-[var(--app-bg)] text-white pt-[calc(var(--app-nav-h)+env(safe-area-inset-top))] font-sans`}>
                <BrandProvider brand={brand}>
                    <RegionProvider exchangeOk={false}>
                        <ClientNav />
                        <main className="relative z-10">{children}</main>
                    </RegionProvider>
                </BrandProvider>
            </body>
        </html>
    );
}
