import '@cloudscape-design/global-styles/index.css';
import './globals.css';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Route 53 Console',
  description: 'A Route 53 console clone: hosted zones and DNS records.',
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
