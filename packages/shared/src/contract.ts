import { z } from 'zod';
import {
  LOAN_AMOUNT_MAX,
  LOAN_AMOUNT_MIN,
  LOAN_TERM_MAX_MONTHS,
  LOAN_TERM_MIN_MONTHS,
  RISK_BANDS,
} from './constants';

// Re-export the domain constants. This module is the browser-safe entry point:
// it contains no Node-only code.
export {
  LOAN_AMOUNT_MAX,
  LOAN_AMOUNT_MIN,
  LOAN_TERM_MAX_MONTHS,
  LOAN_TERM_MIN_MONTHS,
  RISK_BANDS,
  type RiskBand,
} from './constants';

/**
 * The agreed request payload for a commission quote.
 * The web form, the quote API and the vendor API all validate against this schema.
 */
export const QuoteRequestSchema = z.object({
  loanAmount: z
    .number({ required_error: 'Enter a loan amount.', invalid_type_error: 'Enter a loan amount.' })
    .min(LOAN_AMOUNT_MIN, {
      message: `Enter a loan amount between ${LOAN_AMOUNT_MIN} and ${LOAN_AMOUNT_MAX} AUD.`,
    })
    .max(LOAN_AMOUNT_MAX, {
      message: `Enter a loan amount between ${LOAN_AMOUNT_MIN} and ${LOAN_AMOUNT_MAX} AUD.`,
    }),
  loanTermInMonths: z
    .number({
      required_error: 'Enter the loan term in months.',
      invalid_type_error: 'Enter the loan term in months.',
    })
    .int({
      message: `Enter a whole number of months between ${LOAN_TERM_MIN_MONTHS} and ${LOAN_TERM_MAX_MONTHS}.`,
    })
    .min(LOAN_TERM_MIN_MONTHS, {
      message: `Enter a whole number of months between ${LOAN_TERM_MIN_MONTHS} and ${LOAN_TERM_MAX_MONTHS}.`,
    })
    .max(LOAN_TERM_MAX_MONTHS, {
      message: `Enter a whole number of months between ${LOAN_TERM_MIN_MONTHS} and ${LOAN_TERM_MAX_MONTHS}.`,
    }),
  riskBand: z.enum(RISK_BANDS, {
    errorMap: () => ({ message: 'Select a risk band. Use LOW, MEDIUM or HIGH.' }),
  }),
});

/** A validated commission quote request. */
export type QuoteRequest = z.infer<typeof QuoteRequestSchema>;

/**
 * The agreed response payload for a commission quote.
 * The quote API validates every vendor response against this schema before it serves the response.
 */
export const QuoteResponseSchema = z.object({
  quoteId: z.string().uuid({ message: 'quoteId must be a UUID.' }),
  commissionRate: z.number().positive({ message: 'commissionRate must be a positive number.' }),
  totalCommission: z.number().nonnegative({ message: 'totalCommission must be zero or more.' }),
});

/** A validated commission quote. */
export type QuoteResponse = z.infer<typeof QuoteResponseSchema>;
