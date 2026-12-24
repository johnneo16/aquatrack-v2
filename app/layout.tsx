import type { Metadata } from 'next';
import { IBM_Plex_Sans } from 'next/font/google';
import { connection } from 'next/server';
import { Sidebar } from '@/components/sidebar';
import { SiteProvider } from '@/components/site-provider';
import { TopBar } from '@/components/top-bar';
import { getSite } from '@/lib/site';
import './globals.css';

const plex = IBM_Plex_Sans({ subsets: ['latin'], weight: ['400', '500', '600'], variable: '--font-plex' });

export const metadata: Metadata = {
  title: { default: 'AquaTrack', template: '%s, AquaTrack' },
  description: 'See which building runs out of water first, and send a tanker before it does',
};

// Runs before the first paint, so a saved light theme does not flash dark.
const themeScript = "try{if(localStorage.getItem('theme')==='light')document.documentElement.dataset.theme='light'}catch{}";

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  await connection();
  return (
    <html lang="en" data-theme="dark" className={plex.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="grid min-h-dvh grid-rows-[auto_1fr] md:grid-cols-[240px_minmax(0,1fr)] md:grid-rows-1">
        <SiteProvider initial={getSite().snapshot()}>
          <a href="#main" className="fixed top-2 left-2 z-10 rounded-lg bg-primary px-4 py-2 text-primary-foreground not-focus:-translate-y-16">
            Skip to content
          </a>
          <Sidebar />
          <main id="main" tabIndex={-1} className="w-full max-w-[1440px] min-w-0 px-4 pt-4 pb-12 outline-none md:px-8 md:pt-6">
            <TopBar />
            {children}
          </main>
        </SiteProvider>
      </body>
    </html>
  );
}
