'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight, BarChart3, Brain, Cloud, Code2 } from 'lucide-react';
import { Container } from './ui/Container';
import { SectionHeading } from './ui/SectionHeading';
import { Reveal } from './ui/Reveal';
import { cn } from '@/lib/cn';

interface Domain {
  name: string;
  slug: string;
  description: string;
  /**
   * Marketing-only entries for domains that are not in the catalogue yet.
   * They render as labelled, non-interactive items so a visitor can never land
   * on a domain page that does not exist.
   */
  comingSoon?: boolean;
}

interface DomainCategory {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  domains: Domain[];
}

/**
 * Mirrors the 16 domains in MongoDB. The seven `comingSoon` entries have no
 * database row and are deliberately not links.
 */
const domainCategories: DomainCategory[] = [
  {
    id: 'ai',
    label: 'AI & intelligence',
    icon: Brain,
    domains: [
      { name: 'Artificial Intelligence', slug: 'artificial-intelligence', description: 'Intelligent systems & autonomous reasoning' },
      { name: 'Machine Learning', slug: 'machine-learning', description: 'Statistical learning & predictive models' },
      { name: 'Deep Learning', slug: 'deep-learning', description: 'Neural networks & representation learning' },
      { name: 'Generative AI', slug: 'generative-ai', description: 'Content synthesis & creative AI models' },
      { name: 'LLMs', slug: 'llms', description: 'Large language models & foundation systems' },
      { name: 'NLP', slug: 'nlp', description: 'Text analysis, understanding & generation' },
      { name: 'Computer Vision', slug: 'computer-vision', description: 'Image & video perception systems' },
      { name: 'Voice AI', slug: 'voice-ai', description: 'Speech recognition & voice interfaces', comingSoon: true },
      { name: 'Reinforcement Learning', slug: 'reinforcement-learning', description: 'Decision-making through reward optimisation', comingSoon: true },
      { name: 'AI Agents', slug: 'ai-agents', description: 'Autonomous tool-using AI systems', comingSoon: true },
      { name: 'Robotics', slug: 'robotics', description: 'Physical AI control & automation', comingSoon: true },
    ],
  },
  {
    id: 'data',
    label: 'Data & analytics',
    icon: BarChart3,
    domains: [
      { name: 'Data Science', slug: 'data-science', description: 'Insights from structured & unstructured data' },
      { name: 'Data Analytics', slug: 'data-analytics', description: 'Exploratory analysis & dashboards' },
      { name: 'Business Intelligence', slug: 'business-intelligence', description: 'KPI reporting & executive decision support' },
      { name: 'Data Engineering', slug: 'data-engineering', description: 'Pipelines, ETL, and warehouse architecture' },
      { name: 'Big Data', slug: 'big-data', description: 'Distributed processing at scale', comingSoon: true },
    ],
  },
  {
    id: 'development',
    label: 'Software development',
    icon: Code2,
    domains: [
      { name: 'Full Stack Development', slug: 'full-stack-development', description: 'End-to-end web application engineering' },
      { name: 'Mobile App Development', slug: 'mobile-app-development', description: 'iOS, Android & cross-platform apps' },
      { name: 'Desktop Development', slug: 'desktop-development', description: 'Native desktop application architecture' },
    ],
  },
  {
    id: 'infrastructure',
    label: 'Infrastructure & security',
    icon: Cloud,
    domains: [
      { name: 'Cloud Computing', slug: 'cloud-computing', description: 'Cloud platforms, containers & elastic infrastructure' },
      { name: 'Cybersecurity', slug: 'cybersecurity', description: 'Network defense, secure systems & threat detection' },
      { name: 'DevOps & SRE', slug: 'devops', description: 'CI/CD, containers & reliability', comingSoon: true },
      { name: 'Blockchain', slug: 'blockchain', description: 'Decentralized apps & smart contracts', comingSoon: true },
    ],
  },
];

export default function Domains() {
  const [activeTab, setActiveTab] = useState('ai');
  const activeCategory = domainCategories.find((category) => category.id === activeTab)!;

  return (
    <section id="domains" className="border-t border-ink/10 py-20 sm:py-28">
      <Container size="wide">
        <Reveal>
          <SectionHeading
            eyebrow="Explore domains"
            title={
              <>
                16 specialised engineering
                <br className="hidden sm:block" /> domains.
              </>
            }
            description="Sixteen live domains, each with a technology stack, target roles and capstone projects where published. Domains marked Coming soon are not available yet."
          />
        </Reveal>

        <div
          className="mt-10 -mx-1 flex gap-1 overflow-x-auto pb-px no-scrollbar"
          role="tablist"
          aria-label="Domain categories"
        >
          {domainCategories.map((category) => {
            const Icon = category.icon;
            const active = activeTab === category.id;
            return (
              <button
                key={category.id}
                type="button"
                role="tab"
                aria-selected={active}
                aria-controls="domain-grid"
                onClick={() => setActiveTab(category.id)}
                className={cn(
                  'inline-flex shrink-0 items-center gap-2 border-b-2 px-3 py-3 text-xs transition-colors duration-200',
                  active
                    ? 'border-forest text-ink'
                    : 'border-transparent text-ink-faint hover:border-ink/20 hover:text-ink-soft',
                )}
              >
                <Icon className={cn('h-4 w-4', active ? 'text-forest' : 'text-ink-faint')} />
                {category.label}
              </button>
            );
          })}
        </div>

        <div
          id="domain-grid"
          role="tabpanel"
          className="mt-8 grid grid-cols-1 gap-px overflow-hidden rounded-card border border-ink/10 bg-ink/10 sm:grid-cols-2 lg:grid-cols-3"
        >
          {activeCategory.domains.map((domain, index) => {
            const content = (
              <>
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="font-serif text-base leading-snug tracking-[-0.01em] text-ink">
                      {domain.name}
                    </h3>
                    {domain.comingSoon ? (
                      <span className="mt-0.5 shrink-0 rounded-full border border-ink/15 px-2 py-0.5 font-mono text-[9.5px] uppercase tracking-[0.12em] text-ink-faint">
                        Soon
                      </span>
                    ) : (
                      <ArrowUpRight
                        className="mt-0.5 h-4 w-4 shrink-0 text-ink-faint transition-all duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-forest"
                        aria-hidden="true"
                      />
                    )}
                  </div>
                  <p className="mt-1 text-pretty text-sm leading-relaxed text-ink-muted">
                    {domain.description}
                  </p>
                </div>
                <span className="flex items-center justify-between font-mono text-xs uppercase tracking-[0.14em] text-ink-faint">
                  <span>{String(index + 1).padStart(2, '0')}</span>
                  {domain.comingSoon ? (
                    <span className="text-ink-faint">Coming soon</span>
                  ) : (
                    <span className="text-forest">Blueprint</span>
                  )}
                </span>
              </>
            );

            const base = 'flex min-h-[118px] flex-col justify-between gap-4 bg-ivory-warm/75 p-4';

            if (domain.comingSoon) {
              return (
                <div
                  key={domain.slug}
                  aria-disabled="true"
                  className={cn(base, 'cursor-default opacity-70')}
                >
                  {content}
                </div>
              );
            }

            return (
              <Link
                key={domain.slug}
                href={`/domains/${domain.slug}`}
                className={cn(
                  base,
                  'group transition-colors duration-200 hover:bg-ivory-warm/95 focus-visible:bg-ivory-warm',
                )}
              >
                {content}
              </Link>
            );
          })}
        </div>
      </Container>
    </section>
  );
}
