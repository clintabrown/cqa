import { apiErrorBody } from '../api-error';

describe('apiErrorBody', () => {
  it('builds a body without details by default', () => {
    expect(apiErrorBody('NOT_FOUND', 'The route does not exist.')).toEqual({
      error: { code: 'NOT_FOUND', message: 'The route does not exist.' },
    });
  });

  it('keeps field-level details when they are given', () => {
    expect(
      apiErrorBody('VALIDATION_ERROR', 'The request data is not valid.', [
        { path: 'loanAmount', message: 'Enter a loan amount.' },
      ]),
    ).toEqual({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'The request data is not valid.',
        details: [{ path: 'loanAmount', message: 'Enter a loan amount.' }],
      },
    });
  });
});
