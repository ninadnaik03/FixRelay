import { describe, expect, it } from 'vitest';
import { analyticsPath, startPortfolioAnalytics } from '../../client/src/portfolio-analytics.js';

describe('portfolio analytics paths', () => {
  it('uses readable paths for every public navigation area without private IDs or anchors', () => {
    expect(analyticsPath({ page: 'home' })).toBe('/fixrelay');
    expect(analyticsPath({ page: 'home', section: 'benchmarks' })).toBe('/fixrelay/benchmarks');
    expect(analyticsPath({ page: 'docs', section: 'reasoning-methodology', anchor: 'scores' })).toBe('/fixrelay/docs/reasoning-methodology');
    expect(analyticsPath({ page: 'docs', section: 'private-value' })).toBe('/fixrelay/docs/introduction');
    expect(analyticsPath({ page: 'workspace', section: '507f1f77bcf86cd799439011' })).toBe('/fixrelay/workspace/investigation');
    expect(analyticsPath({ page: 'workspace', section: 'overview' })).toBe('/fixrelay/workspace/overview');
    expect(analyticsPath({ page: 'code0-usage', section: 'case-study' })).toBe('/fixrelay/code0-usage');
  });

  it('makes no analytics request from local or preview deployments', () => {
    expect(() => startPortfolioAnalytics('/fixrelay', { location: { hostname: 'localhost', pathname: '/' } })()).not.toThrow();
    expect(() => startPortfolioAnalytics('/fixrelay', { location: { hostname: 'fixrelay-public.vercel.app', pathname: '/fixrelay/' } })()).not.toThrow();
  });
});
