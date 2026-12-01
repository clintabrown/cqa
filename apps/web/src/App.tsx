import { QuoteRequestSchema, type QuoteResponse } from '@cqa/shared/contract';
import { type FormEvent, useRef, useState } from 'react';
import { generateQuote } from './api/quote-api';
import { ErrorBanner } from './components/ErrorBanner';
import { QuoteForm, type QuoteFormValues } from './components/QuoteForm';
import { QuoteResult } from './components/QuoteResult';

type Status = 'idle' | 'submitting' | 'success' | 'error';

const EMPTY_FORM: QuoteFormValues = { loanAmount: '', loanTermInMonths: '', riskBand: '' };

type FieldErrors = Partial<Record<keyof QuoteFormValues, string>>;

export function App() {
  const [values, setValues] = useState<QuoteFormValues>(EMPTY_FORM);
  const [status, setStatus] = useState<Status>('idle');
  const [quote, setQuote] = useState<QuoteResponse | null>(null);
  const [errorMessage, setErrorMessage] = useState('');
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const statusRef = useRef<HTMLOutputElement>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (status === 'submitting') {
      return;
    }

    // Client-side validation with the shared contract schema.
    const parsed = QuoteRequestSchema.safeParse({
      loanAmount: Number(values.loanAmount),
      loanTermInMonths: Number(values.loanTermInMonths),
      riskBand: values.riskBand,
    });
    if (!parsed.success) {
      const errors: FieldErrors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0];
        if (key === 'loanAmount' || key === 'loanTermInMonths' || key === 'riskBand') {
          errors[key] = errors[key] ?? issue.message;
        }
      }
      setFieldErrors(errors);
      return;
    }

    setFieldErrors({});
    setErrorMessage('');
    setStatus('submitting');

    try {
      const result = await generateQuote(parsed.data);
      setQuote(result);
      setStatus('success');
    } catch (error) {
      setQuote(null);
      setErrorMessage(
        error instanceof Error ? error.message : 'The quote request failed. Try again.',
      );
      setStatus('error');
    } finally {
      // Move the focus to the live region so screen reader users hear the outcome.
      statusRef.current?.focus();
    }
  }

  const submitting = status === 'submitting';

  return (
    <main className="page">
      <h1>Commission quote</h1>
      <p className="intro">
        Enter the loan details. Then generate a commission quote from the quote service.
      </p>
      <QuoteForm
        values={values}
        onChange={setValues}
        onSubmit={handleSubmit}
        submitting={submitting}
        fieldErrors={fieldErrors}
      />
      {/* <output> carries the implicit ARIA status role, so screen readers announce it. */}
      <output
        className="status-region"
        aria-live="polite"
        aria-busy={submitting}
        tabIndex={-1}
        ref={statusRef}
      >
        {submitting && <p className="loading">Generating the quote. Please wait.</p>}
        {status === 'error' && errorMessage !== '' && <ErrorBanner message={errorMessage} />}
        {status === 'success' && quote !== null && <QuoteResult quote={quote} />}
      </output>
    </main>
  );
}
