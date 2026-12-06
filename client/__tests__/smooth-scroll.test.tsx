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
}));

vi.mock('lenis', () => ({
  default: vi.fn(() => ({
    start: controls.start,
    stop: controls.stop,
    destroy: controls.destroy,
    on: vi.fn(),
  })),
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
    localStorage.clear();
    document.documentElement.dataset.motion = 'full';
    vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: false })));
  });

  it('stops and resumes smooth scrolling when reduce motion changes', () => {
    render(<SmoothScroll />);

    expect(controls.start).toHaveBeenCalledTimes(1);
    act(() => {
      window.dispatchEvent(new CustomEvent<boolean>('cv:reduce-motion', { detail: true }));
    });
    expect(controls.stop).toHaveBeenCalledTimes(1);
    expect(controls.tickerRemove).toHaveBeenCalledTimes(1);

    localStorage.setItem('cv:reduce-motion', 'off');
    act(() => {
      window.dispatchEvent(new CustomEvent<boolean>('cv:reduce-motion', { detail: false }));
    });
    expect(controls.start).toHaveBeenCalledTimes(2);
    expect(controls.tickerAdd).toHaveBeenCalledTimes(2);
  });

  it('starts stopped when reduced motion was already saved', () => {
    localStorage.setItem('cv:reduce-motion', 'on');

    render(<SmoothScroll />);

    expect(controls.stop).toHaveBeenCalledTimes(1);
    expect(controls.start).not.toHaveBeenCalled();
  });
});
