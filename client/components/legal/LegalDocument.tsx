import React from 'react';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';
import { Container } from '@/components/ui/Container';
import { Eyebrow } from '@/components/ui/Badge';

export interface LegalSection {
  heading: string;
  body: string[];
}

/**
 * Shared chrome for the policy pages.
 *
 * The copy lives in the page that owns it so it can be edited without touching
 * layout. Nothing here claims a legal entity, address, contact channel or
 * certification: those are facts only the operator of a deployment can supply.
 */
export function LegalDocument({
  eyebrow,
  title,
  effectiveDate,
  intro,
  sections,
  footerNote,
}: {
  eyebrow: string;
  title: string;
  effectiveDate: string;
  intro: string;
  sections: LegalSection[];
  footerNote: string;
}) {
  return (
    <main className="flex min-h-screen flex-col text-ink">
      <Navbar />

      <article className="flex-1 pb-24 pt-32 sm:pt-36">
        <Container>
          <div className="mx-auto max-w-3xl">
            <Eyebrow>{eyebrow}</Eyebrow>
            <h1 className="mt-5 text-balance font-serif text-[clamp(2rem,4.6vw,3rem)] leading-[1.08] tracking-[-0.03em] text-ink">
              {title}
            </h1>
            <p className="mt-3 font-mono text-[11px] uppercase tracking-[0.16em] text-ink-faint">
              {effectiveDate}
            </p>
            <p className="mt-6 text-[15px] leading-relaxed text-ink-muted">{intro}</p>

            <div className="mt-12 space-y-10">
              {sections.map((section, index) => {
                const id = `section-${index + 1}`;
                return (
                  <section key={section.heading} aria-labelledby={id}>
                    <h2
                      id={id}
                      className="font-serif text-[1.35rem] leading-snug tracking-[-0.015em] text-ink"
                    >
                      {section.heading}
                    </h2>
                    {section.body.map((paragraph) => (
                      <p
                        key={paragraph.slice(0, 40)}
                        className="mt-3 text-[14px] leading-relaxed text-ink-muted"
                      >
                        {paragraph}
                      </p>
                    ))}
                  </section>
                );
              })}
            </div>

            <p className="mt-12 border-t border-ink/10 pt-6 text-[12.5px] leading-relaxed text-ink-faint">
              {footerNote}
            </p>
          </div>
        </Container>
      </article>

      <Footer />
    </main>
  );
}
