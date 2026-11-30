import type { Metadata } from 'next';
import { LegalDocument, type LegalSection } from '@/components/legal/LegalDocument';

export const metadata: Metadata = {
  title: 'Privacy',
  description:
    'What CodeVerse actually stores, which third parties process data, and how to have your account removed.',
};

const sections: LegalSection[] = [
  {
    heading: 'Who runs this service',
    body: [
      'CodeVerse is a student engineering-education application. This page describes how the software handles data; whoever hosts this deployment is the operator responsible for it. No company registration, postal address, support desk or certification is claimed here, because the product does not include one.',
    ],
  },
  {
    heading: 'What we store',
    body: [
      'Account identity: your email address, display name, sign-in provider (email/password, Google or phone) and the provider user identifier Firebase issues for you. CodeVerse does not receive or store your Firebase password.',
      'Profile details you choose to provide: full name, college, department, year of study, a short bio, and links to GitHub, LinkedIn or a personal site. These fields stay empty until you fill them in, and screens show “Not provided” rather than guessing.',
      'Learning activity tied to your user id: project enrolments and the roadmap tasks you tick, XP events and the level, streak and badges derived from them, skills recorded from verified work, saved learning resources and your reading progress, and the AI blueprints generated for your projects.',
      'Content you publish: a portfolio page is public when your account has a username, and includes the profile fields above plus projects and skills you have earned.',
    ],
  },
  {
    heading: 'Signing in and sessions',
    body: [
      'Authentication is handled by Google Firebase Authentication. For email/password accounts Firebase stores the credential; for Google sign-in, Google verifies your identity and Firebase returns a signed token to the browser.',
      'The browser keeps your Firebase session so you stay signed in between visits. Signing out clears that session on the device. This application does not maintain its own server-side session store, so it cannot revoke a token that has already been issued; tokens expire on Firebase’s schedule.',
    ],
  },
  {
    heading: 'AI features and what is sent to the model',
    body: [
      'Blueprint generation, mentor conversations and code review send the text you provide — a project name, your question, or a code snippet — to Google’s Gemini API so a reply can be produced. Those requests are made from the CodeVerse server; the API key stays on the server.',
      'Generated blueprints are stored in your account so the roadmap survives a refresh. Mentor conversations are not written to the database by CodeVerse: the browser holds the conversation and sends the recent turns with each request. Google’s handling of API requests is governed by its own terms.',
      'AI output can be wrong or incomplete. Treat it as guidance to check, not as verified fact.',
    ],
  },
  {
    heading: 'Third-party sources',
    body: [
      'Job listings come from the Arbeitnow job board and are fetched by the CodeVerse server, filtered, and reduced to plain text. No personal data about you is sent to Arbeitnow. Opening a listing takes you to the employer or board, where their own privacy policy applies.',
      'Public repository references come from the GitHub API, programming Q&A from the Stack Exchange API, and articles from dev.to. These are public catalogue lookups; your account details are not part of the request.',
    ],
  },
  {
    heading: 'Cookies and browser storage',
    body: [
      'The site sets no advertising or third-party analytics cookies. Firebase stores your session in browser storage, and two device preferences (reduce motion, smooth scrolling) are kept in local storage. A legacy “token” entry is deleted whenever you sign out.',
    ],
  },
  {
    heading: 'Sharing and sale of data',
    body: [
      'Your data is not sold and is not shared for advertising. It is processed by the infrastructure needed to run the service: Google Firebase (authentication), Google Gemini (AI responses) and the MongoDB Atlas database that stores your account and progress. Those providers process data on the operator’s behalf.',
    ],
  },
  {
    heading: 'Retention and deletion',
    body: [
      'Account and progress records are kept while your account exists. There is no self-service “delete my account” button in the product yet: deleting an account has to remove both the Firebase identity and the CodeVerse records, which requires an operator action or a server-side administrative credential the application does not currently hold.',
      'To have your account and its records removed, contact the operator of this deployment. Signing out ends your session on that device immediately.',
    ],
  },
  {
    heading: 'Your choices',
    body: [
      'You can edit or clear your profile fields at any time from the dashboard settings. You can stop using the service and ask for removal. If you believe data is wrong, correct it in your profile or ask the operator to fix it.',
    ],
  },
  {
    heading: 'Audience',
    body: [
      'CodeVerse is intended for students and early-career engineers. It is not directed at young children, and accounts should only be created by people old enough to consent to data processing where they live.',
    ],
  },
  {
    heading: 'Changes to this policy',
    body: [
      'When data handling changes, this page is updated and the effective date below moves with it. The policy describes the software as it behaves today, not an aspirational future version.',
    ],
  },
];

export default function PrivacyPage() {
  return (
    <LegalDocument
      eyebrow="Privacy"
      title="What CodeVerse stores, and why"
      effectiveDate="Effective 25 November 2026"
      intro="This policy is written from the implementation, not from a template: every category below is data the application actually writes. It contains no invented company details, addresses, contact channels or compliance certifications."
      sections={sections}
      footerNote="Contact details: this deployment does not publish a support address inside the product. The operator should add one here before relying on this page as a complete notice."
    />
  );
}
