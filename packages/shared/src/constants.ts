/**
 * Domain limits for the commission quote contract.
 * The values are in AUD.
 */

/** The smallest loan amount that the contract accepts. */
export const LOAN_AMOUNT_MIN = 1_000;

/** The largest loan amount that the contract accepts. */
export const LOAN_AMOUNT_MAX = 1_000_000_000;

/** The shortest loan term that the contract accepts, in months. */
export const LOAN_TERM_MIN_MONTHS = 1;

/** The longest loan term that the contract accepts, in months. */
export const LOAN_TERM_MAX_MONTHS = 360;

/** The risk bands that the contract accepts. */
export const RISK_BANDS = ['LOW', 'MEDIUM', 'HIGH'] as const;

/** A risk band for a loan application. */
export type RiskBand = (typeof RISK_BANDS)[number];
