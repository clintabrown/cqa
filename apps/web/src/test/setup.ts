// jsdom does not provide fetch globals. The polyfill supplies them for the tests.
import 'whatwg-fetch';
import '@testing-library/jest-dom';
import { toHaveNoViolations } from 'jest-axe';

expect.extend(toHaveNoViolations);
