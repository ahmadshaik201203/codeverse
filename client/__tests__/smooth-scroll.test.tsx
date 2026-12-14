import React from 'react';
import { act, render } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import SmoothScroll from '@/components/SmoothScroll';

const controls = vi.hoisted(() => ({
  start: vi.fn(),
  stop: vi.fn(),
  destroy: vi.fn(),
  tickerAdd: vi.fn(),
  tickerRemove: vi.fn(),
  lagSmoothing: vi.fn(),
  progress: vi.fn(),
  tweenKill: vi.fn(),
  lenisOptions: null as null | { smoothWheel?: boolean; anchors?: boolean },
}));

vi.mock('lenis', () => ({
  default: vi.fn((options: { smoothWheel?: boolean; anchors?: boolean }) => {
    controls.lenisOptions = options;
    return {
      start: controls.start,
      stop: controls.stop,
      destroy: controls.destroy,
      options,
      on: vi.fn(),
    };
  }),
}));

vi.mock('gsap', () => ({
  default: {
    registerPlugin: vi.fn(),
    ticker: {
      add: controls.tickerAdd,
      remove: controls.tickerRemove,
      lagSmoothing: controls.lagSmoothing,
    },
    to: vi.fn(() => ({ progress: controls.progress, kill: controls.tweenKill })),
  },
}));

vi.mock('gsap/ScrollTrigger', () => ({
  ScrollTrigger: { update: vi.fn() },
}));

describe('SmoothScroll motion preferences', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    controls.lenisOptions = null;
    localStorage.clear();
    document.documentElement.dataset.motion = 'full';
    vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: false })));
  });

  it('leaves wheel input native and toggles only anchor animation with motion preferences', () => {
    render(<SmoothScroll />);

    expect(controls.lenisOptions?.smoothWheel).toBe(false);
    expect(controls.lenisOptions?.anchors).toBe(true);
    act(() => {
      window.dispatchEvent(new CustomEvent<boolean>('cv:reduce-motion', { detail: true }));
    });
    expect(controls.lenisOptions?.anchors).toBe(false);
    expect(controls.stop).not.toHaveBeenCalled();
    expect(controls.start).not.toHaveBeenCalled();
    expect(controls.tickerRemove).toHaveBeenCalledTimes(1);

    localStorage.setItem('cv:reduce-motion', 'off');
    act(() => {
      window.dispatchEvent(new CustomEvent<boolean>('cv:reduce-motion', { detail: false }));
    });
    expect(controls.lenisOptions?.anchors).toBe(true);
    expect(controls.tickerAdd).toHaveBeenCalledTimes(2);
  });

  it('keeps native wheel scrolling available when reduced motion was already saved', () => {
    localStorage.setItem('cv:reduce-motion', 'on');

    render(<SmoothScroll />);

    expect(controls.lenisOptions?.smoothWheel).toBe(false);
    expect(controls.lenisOptions?.anchors).toBe(false);
    expect(controls.stop).not.toHaveBeenCalled();
    expect(controls.start).not.toHaveBeenCalled();
    expect(controls.tickerAdd).not.toHaveBeenCalled();
  });

  it('keeps native wheel scrolling available when the smooth-scroll setting is off', () => {
    render(<SmoothScroll />);

    act(() => {
      window.dispatchEvent(new CustomEvent<boolean>('cv:smooth-scroll', { detail: false }));
    });

    expect(controls.lenisOptions?.smoothWheel).toBe(false);
    expect(controls.lenisOptions?.anchors).toBe(false);
    expect(controls.stop).not.toHaveBeenCalled();
    expect(controls.tickerRemove).toHaveBeenCalledTimes(1);

    act(() => {
      window.dispatchEvent(new CustomEvent<boolean>('cv:smooth-scroll', { detail: true }));
    });

    expect(controls.lenisOptions?.anchors).toBe(true);
    expect(controls.tickerAdd).toHaveBeenCalledTimes(2);
    expect(controls.start).not.toHaveBeenCalled();
  });
});
