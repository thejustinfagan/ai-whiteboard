import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'AI Whiteboard – Sketch to Spec',
  description: 'Draw on the canvas and let AI turn it into functional specs, wireframe notes, architecture docs or user stories.',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#1f2937',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        {/* Load Excalidraw fonts/chunks from our own server instead of unpkg.com */}
        <script dangerouslySetInnerHTML={{ __html: 'window.EXCALIDRAW_ASSET_PATH = "/";' }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
