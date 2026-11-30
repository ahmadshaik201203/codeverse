'use client';

import React from 'react';
import Navbar from './Navbar';
import Footer from './Footer';
import { Container } from './ui/Container';

/**
 * Public shell for read-only pages such as a domain detail.
 *
 * Signed-in learners continue to get the dashboard chrome through the page's
 * own conditional wrapper; this shell is used only when no account is present.
 */
export default function DomainPublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col text-ink">
      <Navbar />
      <main className="flex-1 pb-16 pt-28 sm:pt-32">
        <Container size="wide">{children}</Container>
      </main>
      <Footer />
    </div>
  );
}
