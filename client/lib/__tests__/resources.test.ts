import { describe, expect, it } from 'vitest';
import {
  buildResourceQuery,
  difficultyLabel,
  formatLabel,
  pricingLabel,
  progressLabel,
  RESOURCES_PER_PAGE,
} from '@/lib/resources';

describe('buildResourceQuery', () => {
  it('always includes safe pagination defaults', () => {
    const params = new URLSearchParams(buildResourceQuery({}));
    expect(params.get('page')).toBe('1');
    expect(params.get('limit')).toBe(String(RESOURCES_PER_PAGE));
    expect(params.get('sort')).toBeNull();
    expect(params.get('category')).toBeNull();
  });

  it('carries a trimmed search term and explicit filters', () => {
    const params = new URLSearchParams(
      buildResourceQuery({
        q: '  python ',
        category: 'languages',
        difficulty: 'beginner',
        pricing: 'free',
        page: 3,
        sort: 'title',
      })
    );

    expect(params.get('q')).toBe('python');
    expect(params.get('category')).toBe('languages');
    expect(params.get('difficulty')).toBe('beginner');
    expect(params.get('pricing')).toBe('free');
    expect(params.get('page')).toBe('3');
    expect(params.get('sort')).toBe('title');
  });

  it('drops "all" placeholders and blank searches', () => {
    const params = new URLSearchParams(
      buildResourceQuery({ q: '   ', category: 'all', difficulty: 'all', pricing: 'all' })
    );

    expect(params.get('q')).toBeNull();
    expect(params.get('category')).toBeNull();
    expect(params.get('difficulty')).toBeNull();
    expect(params.get('pricing')).toBeNull();
  });

  it('clamps paging and page size to safe bounds', () => {
    const params = new URLSearchParams(buildResourceQuery({ page: 0, limit: 999 }));
    expect(params.get('page')).toBe('1');
    expect(params.get('limit')).toBe('48');

    const negative = new URLSearchParams(buildResourceQuery({ page: -4, limit: 0 }));
    expect(negative.get('page')).toBe('1');
    expect(negative.get('limit')).toBe('1');
  });
});

describe('labels', () => {
  it('labels difficulty and pricing without overstating free access', () => {
    expect(difficultyLabel('advanced')).toBe('Advanced');
    expect(pricingLabel('free')).toBe('Free');
    expect(pricingLabel('freemium')).toBe('Free to audit');
    expect(pricingLabel('paid')).toBe('Paid');
  });

  it('falls back to a generic format label', () => {
    expect(formatLabel('course')).toBe('Course');
    expect(formatLabel('something-new')).toBe('Resource');
  });

  it('describes progress states', () => {
    expect(progressLabel(null)).toBe('Not started');
    expect(
      progressLabel({ status: 'started', startedAt: '2026-01-01T00:00:00.000Z', completedAt: null })
    ).toBe('In progress');
    expect(
      progressLabel({
        status: 'completed',
        startedAt: '2026-01-01T00:00:00.000Z',
        completedAt: '2026-01-02T00:00:00.000Z',
      })
    ).toBe('Completed');
  });
});
