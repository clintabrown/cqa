import type { QuoteResponse } from '@cqa/shared/contract';

const aud = new Intl.NumberFormat('en-AU', { style: 'currency', currency: 'AUD' });
const percent = new Intl.NumberFormat('en-AU', {
  style: 'percent',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function QuoteResult({ quote }: { quote: QuoteResponse }) {
  return (
    <section className="quote-result">
      <h2>Your quote</h2>
      <dl>
        <div className="result-row">
          <dt>Quote ID</dt>
          <dd className="mono">{quote.quoteId}</dd>
        </div>
        <div className="result-row">
          <dt>Commission rate</dt>
          <dd>{percent.format(quote.commissionRate)}</dd>
        </div>
        <div className="result-row">
          <dt>Total commission (AUD)</dt>
          <dd className="total">{aud.format(quote.totalCommission)}</dd>
        </div>
      </dl>
    </section>
  );
}
