export type ApiErrorDetail = {
    field?: string;
    code?: string;
    message?: string;
};

/** The API's error envelope (`{"error": {"code", "message", "details"}}`). */
export class ApiError extends Error {
    constructor(
        readonly status: number,
        readonly code: string,
        message: string,
        readonly requestId?: string,
        readonly details: ApiErrorDetail[] = [],
    ) {
        super(message);
        this.name = 'ApiError';
    }

    /** The detail with this field, if any ("limit", "current", "email"). */
    detail(field: string): ApiErrorDetail | undefined {
        return this.details.find((d) => d.field === field);
    }
}

export function toApiError(status: number, body: unknown): ApiError {
    const env = body as
        | {
              error?: {
                  code?: string;
                  message?: string;
                  details?: ApiErrorDetail[];
              };
              meta?: { request_id?: string };
          }
        | undefined;
    return new ApiError(
        status,
        env?.error?.code ?? 'http_' + status,
        env?.error?.message ?? `Request failed (${status})`,
        env?.meta?.request_id,
        Array.isArray(env?.error?.details) ? env.error.details : [],
    );
}

/** A network failure (no answer): retried, queued, or shown as offline. */
export function isNetworkError(err: unknown): boolean {
    return (
        err instanceof TypeError ||
        (err instanceof Error &&
            /network|failed to fetch|aborted/i.test(err.message) &&
            !(err instanceof ApiError))
    );
}

/** The contact tier is full (409 PLAN_LIMIT_REACHED for contacts). */
export function isContactLimit(err: unknown): err is ApiError {
    return (
        err instanceof ApiError &&
        err.code === 'PLAN_LIMIT_REACHED' &&
        err.details.some((d) => d.code === 'contacts')
    );
}
