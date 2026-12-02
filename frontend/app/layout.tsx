import type { Metadata } from 'next';
import { Inter, JetBrains_Mono, Space_Grotesk } from 'next/font/google';
import './globals.css';

const spaceGrotesk = Space_Grotesk({
  subsets: ['latin'],
  weight: ['700'],
  variable: '--font-space-grotesk',
  display: 'swap',
});

const inter = Inter({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-inter',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  variable: '--font-jetbrains-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'PeaPod — Team Project & Task Management',
  description:
    'Neo-Brutalist team project and task management platform with project-scoped Kanban boards, work logs, and SQL analytics.',
  openGraph: {
    title: 'PeaPod — Team Project & Task Management',
    description:
      'Neo-Brutalist team project and task management platform with project-scoped Kanban boards, work logs, and SQL analytics.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'PeaPod — Team Project & Task Management',
    description:
      'Neo-Brutalist team project and task management platform with project-scoped Kanban boards, work logs, and SQL analytics.',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${spaceGrotesk.variable} ${inter.variable} ${jetbrainsMono.variable}`}
    >
      <body className="bg-canvas-cream text-on-surface min-h-screen font-body" suppressHydrationWarning>
        {children}
      </body>
    </html>
  );
}
