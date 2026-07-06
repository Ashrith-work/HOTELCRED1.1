import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'HotelCred — Online Credibility Score',
  description:
    'Score a hotel’s online credibility and list the gaps to fix to drive more direct bookings.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
