import type { Metadata } from 'next';
import { LegalDocument, type LegalSection } from '@/components/legal/LegalDocument';

export const metadata: Metadata = {
  title: 'Terms',
  description:
    'The terms for using CodeVerse: accounts, acceptable use, AI output, third-party listings and availability.',
};

const sections: LegalSection[] = [
  {
    heading: 'What CodeVerse is',
    body: [
      'CodeVerse is a learning tool for students and early-career engineers: it generates project blueprints, tracks a roadmap, offers an AI mentor, and links to public learning resources and job listings.',
      'It is not a university, a certification body or a recruitment agency. Completing projects here does not confer an accredited qualification, and nothing on the site should be read as a guarantee of employment, salary or interview outcomes.',
    ],
  },
  {
    heading: 'Your account',
    body: [
      'You need an account to use the learning features. Sign-in is handled by Firebase (email and password, Google, or phone where configured). Keep your credentials private; activity under your account is treated as yours.',
      'Provide accurate profile details, or leave a field empty. Do not create accounts for other people or share one account between several people.',
    ],
  },
  {
    heading: 'Acceptable use',
    body: [
      'Use the service for learning. Do not attempt to access another learner’s data, probe or bypass authentication and authorization, disrupt the service, scrape at a volume that degrades it for others, or exhaust shared AI quotas on purpose.',
      'Do not upload or paste unlawful content, malware, or code you have no right to share. Code you submit for review is sent to an AI model for analysis; do not paste secrets, credentials or other people’s private data into those features.',
    ],
  },
  {
    heading: 'AI-generated content',
    body: [
      'Blueprints, mentor replies and code reviews are produced by a language model. They can be incomplete, outdated or simply wrong. Check anything you intend to rely on, and treat generated code as a draft that needs review and testing.',
      'The output is guidance for your own engineering decisions, not professional, legal or security advice.',
    ],
  },
  {
    heading: 'Third-party content and links',
    body: [
      'Job listings come from the Arbeitnow job board; repository references, Q&A and articles come from GitHub, Stack Exchange and dev.to respectively. CodeVerse does not endorse, vet or guarantee any listing, employer, salary, resource or third-party site.',
      'Applications happen on the employer’s or board’s own site, under their terms. Links open in a new tab and CodeVerse is not responsible for what those sites do with your data.',
    ],
  },
  {
    heading: 'Your work',
    body: [
      'You keep ownership of the code and project ideas you create. You are responsible for making sure they do not infringe anyone else’s rights.',
      'If your account publishes a portfolio, the profile fields, projects, skills and badges on it are publicly visible. Do not publish information you want to keep private.',
    ],
  },
  {
    heading: 'Availability and changes',
    body: [
      'The service is provided as-is and may change, pause or stop. Features can be added, altered or removed, and no uptime guarantee is offered. AI features depend on third-party providers and may be unavailable or rate-limited.',
    ],
  },
  {
    heading: 'Suspension',
    body: [
      'An account may be suspended or removed if it is used to attack the service, access other learners’ data, or otherwise break these terms. Where practical, the reason will be explained.',
    ],
  },
  {
    heading: 'Liability',
    body: [
      'To the extent permitted by applicable law, the operator of this deployment is not liable for indirect or consequential losses arising from use of the service, including lost opportunities based on AI output or third-party listings.',
      'Nothing in these terms limits rights that cannot be limited by law.',
    ],
  },
  {
    heading: 'Changes to these terms',
    body: [
      'These terms are updated when the product changes materially, and the effective date below moves with them. Continuing to use the service after an update means the current version applies.',
    ],
  },
];

export default function TermsPage() {
  return (
    <LegalDocument
      eyebrow="Terms"
      title="Terms of use"
      effectiveDate="Effective 25 November 2026"
      intro="Plain terms for using CodeVerse. This document does not invent a company identity, registered address, jurisdiction clause or certification claim; only the operator of a deployment can add those."
      sections={sections}
      footerNote="Contact details: this deployment does not publish a support address inside the product. The operator should add one here before relying on these terms as a complete agreement."
    />
  );
}
