import type { Metadata } from 'next';
import OopsView from '../components/OopsView';

export const metadata: Metadata = {
  title: 'Oops',
  description: 'The creator is too broke for Spotify Premium right now.',
  robots: { index: false },
};

export default function OopsPage() {
  return <OopsView />;
}
