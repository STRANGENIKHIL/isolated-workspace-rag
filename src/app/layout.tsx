import type { Metadata } from 'next';
import { Inter, EB_Garamond } from 'next/font/google';
import './globals.css';

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  weight: ['300', '400', '500', '600', '700'],
});

const ebGaramond = EB_Garamond({
  subsets: ['latin'],
  variable: '--font-eb-garamond',
  weight: ['400', '500', '600', '700', '800'],
});

export const metadata: Metadata = {
  title: 'Isolated Workspace RAG Assistant',
  description: 'Multi-workspace document retrieval, LLM answers, and workspace-scoped tool calling.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${ebGaramond.variable}`}
    >
      <body>
        <div className="orbs-container">
          <div className="orb orb-mint"></div>
          <div className="orb orb-peach"></div>
          <div className="orb orb-lavender"></div>
          <div className="orb orb-sky"></div>
        </div>
        {children}
      </body>
    </html>
  );
}
