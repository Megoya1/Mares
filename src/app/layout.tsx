import type { Metadata, Viewport } from 'next';
import { ThemeScript } from '@/components/theme';
import { Providers } from '@/app/providers';
import { siteUrl } from '@/lib/env';
import './globals.css';

export const metadata: Metadata = {
  metadataBase: siteUrl ? new URL(siteUrl) : undefined,
  title: {
    default: 'Design OS — استوديو التدريب المهني',
    template: '%s · Design OS',
  },
  description:
    'سبرنت تصميم بمواعيد تسليم حقيقية: بريفات عميل بدل المحاضرات، مراجعة مدير فني مباشرة، وملف أعمال جاهز للعرض.',
  applicationName: 'Design OS',
  manifest: '/manifest.webmanifest',
  appleWebApp: {
    capable: true,
    title: 'Design OS',
    statusBarStyle: 'black-translucent',
  },
  icons: {
    icon: [
      { url: '/icons/favicon-32.png', sizes: '32x32', type: 'image/png' },
      { url: '/icons/favicon-16.png', sizes: '16x16', type: 'image/png' },
      { url: '/icons/mark.svg', type: 'image/svg+xml' },
    ],
    apple: [{ url: '/icons/apple-touch-icon.png', sizes: '180x180' }],
  },
  openGraph: {
    type: 'website',
    locale: 'ar_SA',
    siteName: 'Design OS',
    title: 'Design OS — استوديو التدريب المهني',
    description: 'بريفات عميل، مواعيد تسليم، ومراجعة مدير فني. ١٤ يومًا وملف أعمال جاهز.',
    images: [{ url: '/icons/og-card.png', width: 1200, height: 630, alt: 'Design OS' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Design OS — استوديو التدريب المهني',
    description: 'بريفات عميل، مواعيد تسليم، ومراجعة مدير فني. ١٤ يومًا وملف أعمال جاهز.',
    images: ['/icons/og-card.png'],
  },
  formatDetection: { telephone: false, address: false, email: false },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  themeColor: [
    { media: '(prefers-color-scheme: dark)', color: '#0B0C12' },
    { media: '(prefers-color-scheme: light)', color: '#F7F8FA' },
  ],
  // Notch-safe padding is applied per-surface with env(safe-area-inset-*).
  viewportFit: 'cover',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    /*
     * RTL is a document-level decision, not a per-component one: `dir="rtl"`
     * here is what makes every logical Tailwind utility (ms-/me-/ps-/pe-/
     * start-/end-) resolve to the right physical side, and what makes native
     * controls, text selection and caret movement behave correctly in Arabic.
     */
    <html lang="ar" dir="rtl" data-theme="dark" suppressHydrationWarning>
      <head>
        <ThemeScript />
        {/* Self-hosted, so preload the two faces that render above the fold. */}
        <link
          rel="preload"
          href="/fonts/plex-ar-arabic-600.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
        <link
          rel="preload"
          href="/fonts/plex-ar-arabic-400.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
      </head>
      <body className="min-h-dvh bg-canvas text-fg antialiased">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:start-3 focus:z-[70] focus:rounded-lg focus:bg-accent focus:px-4 focus:py-2 focus:text-sm focus:text-accent-on"
        >
          تجاوز إلى المحتوى
        </a>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
