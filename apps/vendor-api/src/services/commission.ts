import { randomUUID } from 'node:crypto';
import type { QuoteRequest, QuoteResponse, RiskBand } from '@cqa/shared';

/**
 * The commission rate per risk band.
 * The rate is a decimal fraction of the loan amount per year.
 */
export const COMMISSION_RATES: Record<RiskBand, number> = {
  LOW: 0.0125,
  MEDIUM: 0.0175,
  HIGH: 0.025,
};

/** Rounds a money value to two decimal places. */
export function roundTo2(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Creates a commission quote for a validated request.
 * totalCommission = loanAmount x commissionRate x loanTermInMonths / 12, rounded to two decimals.
 */
export function createQuote(request: QuoteRequest): QuoteResponse {
  const commissionRate = COMMISSION_RATES[request.riskBand];
  const totalCommission = roundTo2(
    request.loanAmount * commissionRate * (request.loanTermInMonths / 12),
  );
  return { quoteId: randomUUID(), commissionRate, totalCommission };
}
