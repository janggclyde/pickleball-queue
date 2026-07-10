import type {Metadata} from 'next';
import './globals.css'; // Global styles

export const metadata: Metadata = {
  title: 'Pickleball Queue Generator – Fair Random Rotations & Court Lineups',
  description: 'Free pickleball rotation app. Add players, auto-generate fair random matchups, lock partners together, and drag-and-drop to customize your lineup. No sign-up, works offline.',
  keywords: [
    'pickleball queue app',
    'pickleball rotation generator',
    'pickleball lineup maker',
    'random doubles pairing',
    'court rotation tool'
  ],
  openGraph: {
    title: 'Pickleball Queue Generator – Fair Random Rotations & Court Lineups',
    description: 'Free pickleball rotation app. Add players, auto-generate fair random matchups, lock partners together, and drag-and-drop to customize your lineup. No sign-up, works offline.',
    type: 'website',
    images: [
      {
        url: '/og-image.jpg',
        width: 1200,
        height: 675,
        alt: 'Pickleball Queue Generator Court Layout and Paddles',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Pickleball Queue Generator – Fair Random Rotations & Court Lineups',
    description: 'Free pickleball rotation app. Add players, auto-generate fair random matchups, lock partners together, and drag-and-drop to customize your lineup. No sign-up, works offline.',
    images: ['/og-image.jpg'],
  },
};

export default function RootLayout({children}: {children: React.ReactNode}) {
  return (
    <html lang="en">
      <body suppressHydrationWarning className="antialiased min-h-screen bg-[#f0f4f0] text-slate-900 selection:bg-[#e2f13c] selection:text-[#3e6b39]">
        {children}
      </body>
    </html>
  );
}
