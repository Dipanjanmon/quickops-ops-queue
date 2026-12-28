import './globals.css';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'QuickOps Ops Queue',
  description: 'Request Triage and Deterministic Assignment Dashboard',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="antialiased bg-slate-900 text-slate-100">{children}</body>
    </html>
  );
}