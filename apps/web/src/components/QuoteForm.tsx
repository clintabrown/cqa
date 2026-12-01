import {
  LOAN_AMOUNT_MAX,
  LOAN_AMOUNT_MIN,
  LOAN_TERM_MAX_MONTHS,
  LOAN_TERM_MIN_MONTHS,
  RISK_BANDS,
} from '@cqa/shared/contract';
import type { FormEvent } from 'react';

/** The raw form values. All values are strings until the submit converts them. */
export interface QuoteFormValues {
  loanAmount: string;
  loanTermInMonths: string;
  riskBand: string;
}

export type QuoteFormFieldErrors = Partial<Record<keyof QuoteFormValues, string>>;

interface QuoteFormProps {
  values: QuoteFormValues;
  onChange: (values: QuoteFormValues) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  submitting: boolean;
  fieldErrors: QuoteFormFieldErrors;
}

export function QuoteForm({ values, onChange, onSubmit, submitting, fieldErrors }: QuoteFormProps) {
  function setField(key: keyof QuoteFormValues, value: string): void {
    onChange({ ...values, [key]: value });
  }

  return (
    <form className="quote-form" onSubmit={onSubmit} noValidate>
      <div className="field">
        <label htmlFor="loanAmount">Loan amount (AUD)</label>
        <input
          id="loanAmount"
          name="loanAmount"
          type="number"
          inputMode="decimal"
          min={LOAN_AMOUNT_MIN}
          max={LOAN_AMOUNT_MAX}
          step={0.01}
          placeholder="For example 25000"
          value={values.loanAmount}
          onChange={(event) => setField('loanAmount', event.target.value)}
          aria-describedby={fieldErrors.loanAmount !== undefined ? 'loanAmount-error' : undefined}
          aria-invalid={fieldErrors.loanAmount !== undefined}
        />
        {fieldErrors.loanAmount !== undefined && (
          <p className="field-error" id="loanAmount-error">
            {fieldErrors.loanAmount}
          </p>
        )}
      </div>

      <div className="field">
        <label htmlFor="loanTermInMonths">Loan term (months)</label>
        <input
          id="loanTermInMonths"
          name="loanTermInMonths"
          type="number"
          inputMode="numeric"
          min={LOAN_TERM_MIN_MONTHS}
          max={LOAN_TERM_MAX_MONTHS}
          step={1}
          placeholder="For example 36"
          value={values.loanTermInMonths}
          onChange={(event) => setField('loanTermInMonths', event.target.value)}
          aria-describedby={
            fieldErrors.loanTermInMonths !== undefined ? 'loanTermInMonths-error' : undefined
          }
          aria-invalid={fieldErrors.loanTermInMonths !== undefined}
        />
        {fieldErrors.loanTermInMonths !== undefined && (
          <p className="field-error" id="loanTermInMonths-error">
            {fieldErrors.loanTermInMonths}
          </p>
        )}
      </div>

      <div className="field">
        <label htmlFor="riskBand">Risk band</label>
        <select
          id="riskBand"
          name="riskBand"
          value={values.riskBand}
          onChange={(event) => setField('riskBand', event.target.value)}
          aria-describedby={fieldErrors.riskBand !== undefined ? 'riskBand-error' : undefined}
          aria-invalid={fieldErrors.riskBand !== undefined}
        >
          <option value="">Select a risk band</option>
          {RISK_BANDS.map((band) => (
            <option key={band} value={band}>
              {band}
            </option>
          ))}
        </select>
        {fieldErrors.riskBand !== undefined && (
          <p className="field-error" id="riskBand-error">
            {fieldErrors.riskBand}
          </p>
        )}
      </div>

      <button type="submit" disabled={submitting}>
        {submitting ? 'Generating...' : 'Generate quote'}
      </button>
    </form>
  );
}
