import './globals.css';
import type { Metadata, Viewport } from 'next';

export const metadata: Metadata = { title: 'Bagan Field Guide', description: 'A practical offline-first Bagan route companion', manifest: '/manifest.webmanifest' };
export const viewport: Viewport = { themeColor: '#18352d' };
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
