import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { Shell } from '@/components/shell/Shell';
import { THEME_SCRIPT } from '@/lib/theme-script';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'Mathematical Visualization Studio', template: '%s | Mathematical Visualization Studio' },
  description: 'Interactive figures and animations for functions, linear algebra, calculus, differential equations, statistics, geometry and fractals.',
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: [{ media: '(prefers-color-scheme: dark)', color: '#0a1c21' }, { media: '(prefers-color-scheme: light)', color: '#e9f0ea' }] };

export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="en" data-theme="dark" suppressHydrationWarning>
    <head><script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} /></head>
    <body><Shell>{children}</Shell></body>
  </html>;
}
