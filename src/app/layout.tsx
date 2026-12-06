import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'DollarKothayKoto — USD Cost & Dynamic Product Pricing Engine',
  description:
    'Financial acquisition cost calculator, payment fee tracker, universal tax/VAT engine, and dynamic BDT product pricing desk.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen font-sans antialiased">{children}</body>
    </html>
  );
}
