import type { Metadata } from 'next';
import { NotificationsProvider } from '@/components/NotificationsProvider';
import { ToastProvider } from '@/components/ToastProvider';
import './globals.css';

export const metadata: Metadata = {
  title: 'Ping — Real-time Social & Communities',
  description:
    'Ping combines public social feeds, communities, and private messaging in a minimal dark interface.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-[var(--bg-canvas)] font-sans text-[var(--text-primary)] antialiased">
        <ToastProvider>
          <NotificationsProvider>{children}</NotificationsProvider>
        </ToastProvider>
      </body>
    </html>
  );
}
