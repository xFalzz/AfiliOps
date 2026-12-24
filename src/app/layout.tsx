import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'AfiliOps Backend API',
  description:
    'Autonomous Micro-Influencer Compliance & Commission Escrow Agent Backend (BE-Local-Engine)',
};

export default function RootLayout({ children }: { readonly children: ReactNode }) {
  return (
    <html lang="id">
      <body>{children}</body>
    </html>
  );
}
