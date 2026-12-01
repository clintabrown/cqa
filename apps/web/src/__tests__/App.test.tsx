import { render } from '@testing-library/react';
import { screen, waitFor } from '@testing-library/dom';
import userEvent from '@testing-library/user-event';
import { axe } from 'jest-axe';
import { App } from '../App';

const validQuote = {
  quoteId: '4f7c1d2e-9a3b-4e6a-8f1d-0b2c3d4e5f60',
  commissionRate: 0.0175,
  totalCommission: 1312.5,
};

const validRequest = {
  loanAmount: 25000,
  loanTermInMonths: 36,
  riskBand: 'MEDIUM',
};

function mockFetch(implementation: () => Promise<unknown>) {
  return jest.fn().mockImplementation(implementation) as unknown as typeof fetch;
}

async function fillValidForm(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText('Loan amount (AUD)'), '25000');
  await user.type(screen.getByLabelText('Loan term (months)'), '36');
  await user.selectOptions(screen.getByLabelText('Risk band'), 'MEDIUM');
}

describe('App form validation', () => {
  it('shows field errors for invalid numbers and does not call the API', async () => {
    const user = userEvent.setup();
    const fetchMock = mockFetch(() => Promise.resolve(new Response()));
    globalThis.fetch = fetchMock;
    render(<App />);

    await user.type(screen.getByLabelText('Loan amount (AUD)'), '0');
    await user.type(screen.getByLabelText('Loan term (months)'), '3');
    await user.click(screen.getByRole('button', { name: 'Generate quote' }));

    expect(await screen.findByText('Enter a loan amount between 1000 and 5000000 AUD.')).toBeVisible();
    expect(
      await screen.findByText('Enter a whole number of months between 6 and 360.')
    ).toBeVisible();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('shows a friendly error when the risk band is not selected', async () => {
    const user = userEvent.setup();
    globalThis.fetch = mockFetch(() => Promise.resolve(new Response()));
    render(<App />);

    await user.type(screen.getByLabelText('Loan amount (AUD)'), '25000');
    await user.type(screen.getByLabelText('Loan term (months)'), '36');
    await user.click(screen.getByRole('button', { name: 'Generate quote' }));

    expect(await screen.findByText('Select a risk band. Use LOW, MEDIUM or HIGH.')).toBeVisible();
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });
});

describe('App loading state', () => {
  it('disables the button and announces work in progress', async () => {
    const user = userEvent.setup();
    let resolveFetch: (value: Response) => void = () => {};
    globalThis.fetch = mockFetch(
      () =>
        new Promise<Response>((resolve) => {
          resolveFetch = resolve;
        })
    );
    render(<App />);

    await fillValidForm(user);
    await user.click(screen.getByRole('button', { name: 'Generate quote' }));

    const statusRegion = screen.getByRole('status');
    expect(statusRegion).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByText('Generating the quote. Please wait.')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Generating...' })).toBeDisabled();

    resolveFetch(
      new Response(JSON.stringify(validQuote), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    );
    await waitFor(() => {
      expect(screen.getByText('Your quote')).toBeVisible();
    });
  });
});

describe('App success state', () => {
  it('renders the quote in AUD with the rate as a percentage', async () => {
    const user = userEvent.setup();
    globalThis.fetch = mockFetch(
      () =>
        Promise.resolve(
          new Response(JSON.stringify(validQuote), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          })
        )
    );
    render(<App />);

    await fillValidForm(user);
    await user.click(screen.getByRole('button', { name: 'Generate quote' }));

    expect(await screen.findByText('Your quote')).toBeVisible();
    expect(screen.getByText('1.75%')).toBeVisible();
    expect(screen.getByText('$1,312.50')).toBeVisible();
    expect(screen.getByText(validQuote.quoteId)).toBeVisible();

    // The focus moves to the live region so screen reader users hear the result.
    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveFocus();
    });
  });

  it('sends the validated loan details to the API', async () => {
    const user = userEvent.setup();
    globalThis.fetch = mockFetch(
      () =>
        Promise.resolve(
          new Response(JSON.stringify(validQuote), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          })
        )
    );
    render(<App />);

    await fillValidForm(user);
    await user.click(screen.getByRole('button', { name: 'Generate quote' }));
    await screen.findByText('Your quote');

    expect(globalThis.fetch).toHaveBeenCalledWith(
      '/api/quotes',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify(validRequest),
      })
    );
  });
});

describe('App error state', () => {
  it('shows the friendly message from the API on a failure', async () => {
    const user = userEvent.setup();
    globalThis.fetch = mockFetch(
      () =>
        Promise.resolve(
          new Response(
            JSON.stringify({
              error: {
                code: 'QUOTE_SERVICE_UNAVAILABLE',
                message: 'The quote service is temporarily unavailable. Try again.',
              },
            }),
            { status: 502, headers: { 'content-type': 'application/json' } }
          )
        )
    );
    render(<App />);

    await fillValidForm(user);
    await user.click(screen.getByRole('button', { name: 'Generate quote' }));

    expect(await screen.findByRole('alert')).toBeVisible();
    expect(screen.getByText('The quote could not be generated')).toBeVisible();
    expect(screen.getByText('The quote service is temporarily unavailable. Try again.')).toBeVisible();
    expect(screen.queryByText('Your quote')).not.toBeInTheDocument();
  });

  it('shows a friendly message when the API cannot be reached', async () => {
    const user = userEvent.setup();
    globalThis.fetch = mockFetch(() => Promise.reject(new TypeError('network down')));
    render(<App />);

    await fillValidForm(user);
    await user.click(screen.getByRole('button', { name: 'Generate quote' }));

    expect(await screen.findByText('The quote service could not be reached. Try again.')).toBeVisible();
  });
});

describe('accessibility', () => {
  it('has no WCAG violations on the initial page', async () => {
    globalThis.fetch = mockFetch(() => Promise.resolve(new Response()));
    const { container } = render(<App />);

    const results = await axe(container);
    expect(results).toHaveNoViolations();
  });

  it('has no WCAG violations on the result page', async () => {
    const user = userEvent.setup();
    globalThis.fetch = mockFetch(
      () =>
        Promise.resolve(
          new Response(JSON.stringify(validQuote), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          })
        )
    );
    const { container } = render(<App />);

    await fillValidForm(user);
    await user.click(screen.getByRole('button', { name: 'Generate quote' }));
    await screen.findByText('Your quote');

    const results = await axe(container);
    expect(results).toHaveNoViolations();
  });
});
