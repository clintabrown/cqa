import { QuoteRequestSchema, type QuoteResponse } from '@cqa/shared/contract';
import { type FormEvent, useRef, useState } from 'react';
import { QuoteApiError, generateQuote } from './api/quote-api';
import {
  clearStoredAuthorization,
  readStoredAuthorization,
  storeAuthorization,
} from './api/staff-auth';
import { ErrorBanner } from './components/ErrorBanner';
import { QuoteForm, type QuoteFormValues } from './components/QuoteForm';
import { QuoteResult } from './components/QuoteResult';
import { StaffLogin } from './components/StaffLogin';

type Status = 'idle' | 'submitting' | 'success' | 'error';

const EMPTY_FORM: QuoteFormValues = { loanAmount: '', loanTermInMonths: '', riskBand: '' };

type FieldErrors = Partial<Record<keyof QuoteFormValues, string>>;

export function App() {
  const [authorization, setAuthorization] = useState<string | null>(readStoredAuthorization);
  const [notice, setNotice] = useState('');

  function handleSignedIn(value: string): void {
    storeAuthorization(value);
    setNotice('');
    setAuthorization(value);
  }

  function handleSignOut(message = ''): void {
    clearStoredAuthorization();
    setNotice(message);
    setAuthorization(null);
  }

  if (authorization === null) {
    return <StaffLogin notice={notice} onSignedIn={handleSignedIn} />;
  }

  return (
    <QuotePage
      authorization={authorization}
      onSignOut={() => handleSignOut()}
      onUnauthorized={() => handleSignOut('Your sign-in has expired. Sign in again.')}
    />
  );
}

interface QuotePageProps {
  authorization: string;
  onSignOut: () => void;
  onUnauthorized: () => void;
}

function QuotePage({ authorization, onSignOut, onUnauthorized }: QuotePageProps) {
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
      const result = await generateQuote(parsed.data, { authorization });
      setQuote(result);
      setStatus('success');
    } catch (error) {
      if (error instanceof QuoteApiError && error.status === 401) {
        onUnauthorized();
        return;
      }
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
      <div className="page-header">
        <h1>Commission quote</h1>
        <button type="button" className="sign-out" onClick={onSignOut}>
          Sign out
        </button>
      </div>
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
