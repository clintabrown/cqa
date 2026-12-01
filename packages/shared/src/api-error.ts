/** One field-level validation failure. */
export interface ApiErrorDetail {
  /** The field that failed, in dot notation. */
  path: string;
  /** The reason that the field failed. */
  message: string;
}

/**
 * The error body that both APIs return.
 * Every error response uses this shape. This is the only error shape in the system.
 */
export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    details?: ApiErrorDetail[];
  };
}

/** Builds an error body. */
export function apiErrorBody(
  code: string,
  message: string,
  details?: ApiErrorDetail[],
): ApiErrorBody {
  if (details === undefined) {
    return { error: { code, message } };
  }
  return { error: { code, message, details } };
}
