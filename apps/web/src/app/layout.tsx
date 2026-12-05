import type { Metadata } from 'next';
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
      <body className="min-h-screen bg-[#07080A] font-sans text-[#F3F5F8] antialiased">
        {children}
      </body>
    </html>
  );
}
