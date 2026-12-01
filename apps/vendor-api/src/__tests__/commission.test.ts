import { COMMISSION_RATES, createQuote, roundTo2 } from '../services/commission';

describe('createQuote', () => {
  it('uses the agreed rate for each band', () => {
    expect(COMMISSION_RATES.LOW).toBe(0.0125);
    expect(COMMISSION_RATES.MEDIUM).toBe(0.0175);
    expect(COMMISSION_RATES.HIGH).toBe(0.025);
  });

  it('scales the total commission with the loan term', () => {
    const twelveMonths = createQuote({ loanAmount: 12_000, loanTermInMonths: 12, riskBand: 'LOW' });
    const sixMonths = createQuote({ loanAmount: 12_000, loanTermInMonths: 6, riskBand: 'LOW' });

    expect(twelveMonths.commissionRate).toBe(0.0125);
    expect(twelveMonths.totalCommission).toBe(150);
    expect(sixMonths.totalCommission).toBe(75);
  });

  it('scales the total commission with the loan amount', () => {
    const quote = createQuote({ loanAmount: 24_000, loanTermInMonths: 12, riskBand: 'MEDIUM' });

    expect(quote.totalCommission).toBe(420);
  });

  it('rounds the total commission to two decimals', () => {
    // 1000 x 0.0125 x 7/12 = 7.291666...
    const quote = createQuote({ loanAmount: 1000, loanTermInMonths: 7, riskBand: 'LOW' });

    expect(quote.totalCommission).toBe(7.29);
  });

  it('returns a unique UUID for each quote', () => {
    const request = { loanAmount: 12_000, loanTermInMonths: 12, riskBand: 'HIGH' } as const;
    const first = createQuote(request);
    const second = createQuote(request);

    expect(first.quoteId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
    );
    expect(first.quoteId).not.toBe(second.quoteId);
  });
});

describe('roundTo2', () => {
  it('rounds up and down to two decimals', () => {
    expect(roundTo2(7.291_666)).toBe(7.29);
    expect(roundTo2(7.299)).toBe(7.3);
  });
});
