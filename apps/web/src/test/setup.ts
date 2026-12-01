// jsdom does not provide fetch globals. The polyfill supplies them for the tests.
import { TextDecoder, TextEncoder } from 'node:util';
import 'whatwg-fetch';
import '@testing-library/jest-dom';
import { toHaveNoViolations } from 'jest-axe';

if (globalThis.TextEncoder === undefined) {
  Object.assign(globalThis, { TextEncoder });
}
if (globalThis.TextDecoder === undefined) {
  Object.assign(globalThis, { TextDecoder });
}

expect.extend(toHaveNoViolations);
