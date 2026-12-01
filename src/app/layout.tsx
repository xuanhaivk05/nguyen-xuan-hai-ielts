import type { Metadata } from 'next';
import { Plus_Jakarta_Sans } from 'next/font/google';
import './globals.css';

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-jakarta',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Nguyen Xuan Hai IELTS — Writing Task 1 & Task 2 Studio',
  description:
    'Personal single-user IELTS Academic Writing Task 1 and Task 2 practice studio with strict rubric-aligned examiner feedback.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={plusJakartaSans.variable}>
      <body className="min-h-screen bg-[#EDEDED] p-2 text-[#0A0A0A] antialiased sm:p-3.5 md:p-5">
        {children}
      </body>
    </html>
  );
}
