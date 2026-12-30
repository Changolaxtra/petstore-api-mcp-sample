import { AxiosError, isAxiosError } from 'axios';
import type { ErrorCategory } from './tool-error';
import { throwStructuredError } from './tool-error';

interface ApiErrorBody {
  statusCode?: number;
  message?: string | string[];
}

interface ApiErrorDetails {
  errorCategory: ErrorCategory;
  isRetryable: boolean;
  message: string;
}

function extractMessage(data: unknown): string | undefined {
  if (typeof data === 'string') {
    return data;
  }
  if (data && typeof data === 'object' && 'message' in data) {
    const { message } = data as ApiErrorBody;
    if (Array.isArray(message)) {
      return message.join(', ');
    }
    return message;
  }
  return undefined;
}

/**
 * Decides the errorCategory/isRetryable/message for an Axios failure from
 * calling the Pet Store API. Shared by both throwApiCallError (the
 * JSON-structured error @Tool methods use) and throwPlainApiError (the
 * plain-message error @Prompt/@Resource methods use, since LeanMCP's
 * prompt/resource handlers don't preserve a parseable envelope the way the
 * @Tool content[]/isError shape does — research.md §2 of
 * 008-mcp-prompts-resources).
 *
 * `resourceLabel` names the kind of resource the caller was addressing
 * (e.g. "pet", "order", or "resource" when a 404 could mean a different
 * entity than the one the tool itself represents, such as place_order's
 * referenced pet) — it only affects the `not_found`/`permanent` message
 * text, not the errorCategory itself (data-model.md's ErrorCategory table,
 * research.md §4 of 007-mcp-store-tools).
 */
function buildApiErrorDetails(error: unknown, resourceLabel: string): ApiErrorDetails {
  if (isAxiosError(error)) {
    const axiosError = error as AxiosError;
    if (axiosError.response) {
      const detail = extractMessage(axiosError.response.data) ?? axiosError.message;
      if (axiosError.response.status >= 500) {
        return {
          errorCategory: 'transient',
          isRetryable: true,
          message: `The Pet Store API failed to process the request (status ${axiosError.response.status}). Try again later. Detail: ${detail}`,
        };
      }
      if (axiosError.response.status === 404) {
        return {
          errorCategory: 'not_found',
          isRetryable: false,
          message: `The requested ${resourceLabel} could not be found. Detail: ${detail}`,
        };
      }
      return {
        errorCategory: 'validation',
        isRetryable: false,
        message: `The Pet Store API rejected the request (status ${axiosError.response.status}): ${detail}`,
      };
    }
    return {
      errorCategory: 'transient',
      isRetryable: true,
      message: 'Could not reach the Pet Store API. The service may be starting up or unavailable.',
    };
  }
  return {
    errorCategory: 'permanent',
    isRetryable: false,
    message:
      error instanceof Error
        ? error.message
        : `An unexpected error occurred while handling this ${resourceLabel} request.`,
  };
}

/**
 * Maps an Axios failure from calling the Pet Store API into a structured
 * tool error (see tool-error.ts) and throws it — so the MCP layer never
 * surfaces a raw Axios exception/stack trace to the calling agent
 * (packages/mcp/CLAUDE.md), and the agent still gets errorCategory/
 * isRetryable/attempted_query alongside a human-readable message.
 *
 * Used by @Tool methods only — see throwPlainApiError for @Prompt/@Resource
 * methods.
 */
export function throwApiCallError(
  error: unknown,
  attemptedQuery: string,
  resourceLabel: string,
): never {
  const details = buildApiErrorDetails(error, resourceLabel);
  throwStructuredError({
    errorCategory: details.errorCategory,
    isRetryable: details.isRetryable,
    message: details.message,
    attempted_query: attemptedQuery,
    partial_results: null,
  });
}

/**
 * Maps an Axios failure from calling the Pet Store API into a plain, clear
 * Error and throws it — for @Prompt/@Resource methods, whose request
 * handlers rethrow with their own wrapping (e.g.
 * `Failed to read resource <uri>: <message>`) rather than preserving a
 * parseable content[]/isError envelope, so there is nothing for a caller to
 * gain from a JSON-encoded message here (research.md §2 of
 * 008-mcp-prompts-resources).
 */
export function throwPlainApiError(error: unknown, resourceLabel: string): never {
  const details = buildApiErrorDetails(error, resourceLabel);
  throw new Error(details.message);
}
