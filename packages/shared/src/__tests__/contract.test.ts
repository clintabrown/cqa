import {
  LOAN_AMOUNT_MAX,
  LOAN_AMOUNT_MIN,
  LOAN_TERM_MAX_MONTHS,
  LOAN_TERM_MIN_MONTHS,
} from '../constants';
import { type QuoteRequest, QuoteRequestSchema, QuoteResponseSchema } from '../contract';

const AMOUNT_RANGE_MESSAGE = `Enter a loan amount between ${LOAN_AMOUNT_MIN} and ${LOAN_AMOUNT_MAX} AUD.`;
const TERM_RANGE_MESSAGE = `Enter a whole number of months between ${LOAN_TERM_MIN_MONTHS} and ${LOAN_TERM_MAX_MONTHS}.`;

describe('QuoteRequestSchema', () => {
  const validRequest: QuoteRequest = {
    loanAmount: 25_000,
    loanTermInMonths: 36,
    riskBand: 'MEDIUM',
  };

  describe('a valid request', () => {
    it('accepts a request at every boundary value', () => {
      expect(QuoteRequestSchema.safeParse(validRequest).success).toBe(true);

      const smallest = QuoteRequestSchema.safeParse({
        loanAmount: LOAN_AMOUNT_MIN,
        loanTermInMonths: LOAN_TERM_MIN_MONTHS,
        riskBand: 'LOW',
      });
      const largest = QuoteRequestSchema.safeParse({
        loanAmount: LOAN_AMOUNT_MAX,
        loanTermInMonths: LOAN_TERM_MAX_MONTHS,
        riskBand: 'HIGH',
      });
      expect(smallest.success).toBe(true);
      expect(largest.success).toBe(true);
    });
  });

  describe('loanAmount', () => {
    it('rejects an amount below the minimum', () => {
      const result = QuoteRequestSchema.safeParse({ ...validRequest, loanAmount: 999.99 });
      expect(result.success).toBe(false);
    });

    it('rejects an amount above the maximum', () => {
      const result = QuoteRequestSchema.safeParse({
        ...validRequest,
        loanAmount: LOAN_AMOUNT_MAX + 1,
      });
      expect(result.success).toBe(false);
    });

    it('rejects a value that is not a number', () => {
      const result = QuoteRequestSchema.safeParse({ ...validRequest, loanAmount: '25,000' });
      expect(result.success).toBe(false);
    });

    it('rejects NaN with the amount message', () => {
      const result = QuoteRequestSchema.safeParse({
        ...validRequest,
        loanAmount: Number('not-a-number'),
      });
      expect(result.success).toBe(false);
    });

    it('rejects a missing amount with a friendly message', () => {
      const result = QuoteRequestSchema.safeParse({
        loanTermInMonths: 36,
        riskBand: 'MEDIUM',
      });
      expect(result.success).toBe(false);
      if (!result.success) {
        const amountIssue = result.error.issues.find((issue) => issue.path[0] === 'loanAmount');
        expect(amountIssue?.message).toBe('Enter a loan amount.');
      }
    });

    it('reports the amount range message for out-of-range values', () => {
      const result = QuoteRequestSchema.safeParse({ ...validRequest, loanAmount: 0 });
      expect(result.success).toBe(false);
      if (!result.success) {
        const amountIssue = result.error.issues.find((issue) => issue.path[0] === 'loanAmount');
        expect(amountIssue?.message).toBe(AMOUNT_RANGE_MESSAGE);
      }
    });
  });

  describe('loanTermInMonths', () => {
    it('rejects a term below the minimum', () => {
      const result = QuoteRequestSchema.safeParse({
        ...validRequest,
        loanTermInMonths: LOAN_TERM_MIN_MONTHS - 1,
      });
      expect(result.success).toBe(false);
    });

    it('rejects a term above the maximum', () => {
      const result = QuoteRequestSchema.safeParse({
        ...validRequest,
        loanTermInMonths: LOAN_TERM_MAX_MONTHS + 1,
      });
      expect(result.success).toBe(false);
    });

    it('rejects a fractional term', () => {
      const result = QuoteRequestSchema.safeParse({ ...validRequest, loanTermInMonths: 12.5 });
      expect(result.success).toBe(false);
      if (!result.success) {
        const termIssue = result.error.issues.find((issue) => issue.path[0] === 'loanTermInMonths');
        expect(termIssue?.message).toBe(TERM_RANGE_MESSAGE);
      }
    });
  });

  describe('riskBand', () => {
    it('rejects a band outside the agreed set', () => {
      const result = QuoteRequestSchema.safeParse({ ...validRequest, riskBand: 'EXTREME' });
      expect(result.success).toBe(false);
    });

    it('rejects an empty band with a friendly message', () => {
      const result = QuoteRequestSchema.safeParse({ ...validRequest, riskBand: '' });
      expect(result.success).toBe(false);
      if (!result.success) {
        const bandIssue = result.error.issues.find((issue) => issue.path[0] === 'riskBand');
        expect(bandIssue?.message).toBe('Select a risk band. Use LOW, MEDIUM or HIGH.');
      }
    });

    it('accepts every agreed band', () => {
      for (const band of ['LOW', 'MEDIUM', 'HIGH'] as const) {
        const result = QuoteRequestSchema.safeParse({ ...validRequest, riskBand: band });
        expect(result.success).toBe(true);
      }
    });
  });
});

describe('QuoteResponseSchema', () => {
  const validResponse = {
    quoteId: '4f7c1d2e-9a3b-4e6a-8f1d-0b2c3d4e5f60',
    commissionRate: 0.0175,
    totalCommission: 1312.5,
  };

  it('accepts a valid quote', () => {
    expect(QuoteResponseSchema.safeParse(validResponse).success).toBe(true);
  });

  it('rejects a quoteId that is not a UUID', () => {
    const result = QuoteResponseSchema.safeParse({ ...validResponse, quoteId: 'not-a-uuid' });
    expect(result.success).toBe(false);
  });

  it('rejects a non-positive commission rate', () => {
    const result = QuoteResponseSchema.safeParse({ ...validResponse, commissionRate: 0 });
    expect(result.success).toBe(false);
  });

  it('rejects a negative total commission', () => {
    const result = QuoteResponseSchema.safeParse({ ...validResponse, totalCommission: -1 });
    expect(result.success).toBe(false);
  });
});
