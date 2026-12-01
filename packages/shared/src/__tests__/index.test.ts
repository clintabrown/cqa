import * as contractEntry from '../contract';
import * as shared from '../index';

/**
 * These tests read every re-exported name. They keep the coverage honest, and
 * they protect the public API surface: a broken export fails the suite.
 */

const PUBLIC_NAMES = [
  'apiErrorBody',
  'createLogger',
  'LOAN_AMOUNT_MAX',
  'LOAN_AMOUNT_MIN',
  'LOAN_TERM_MAX_MONTHS',
  'LOAN_TERM_MIN_MONTHS',
  'QuoteRequestSchema',
  'QuoteResponseSchema',
  'RISK_BANDS',
] as const;

describe('the package entry', () => {
  it('exports every public name', () => {
    expect(Object.keys(shared).sort()).toEqual([...PUBLIC_NAMES].sort());
    for (const name of PUBLIC_NAMES) {
      expect((shared as Record<string, unknown>)[name]).toBeDefined();
    }
  });

  it('exports the browser-safe contract entry with the domain constants', () => {
    const names = Object.keys(contractEntry).sort();
    expect(names).toContain('QuoteRequestSchema');
    expect(names).toContain('QuoteResponseSchema');
    expect(names).toContain('LOAN_AMOUNT_MIN');
    expect(names).toContain('RISK_BANDS');
    for (const name of names) {
      expect((contractEntry as Record<string, unknown>)[name]).toBeDefined();
    }
  });
});
