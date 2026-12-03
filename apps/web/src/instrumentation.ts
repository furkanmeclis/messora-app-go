import type { Instrumentation } from 'next';

/**
 * A page, route handler or server action that fails on the server goes to
 * Messora's own error tracking (admin panel → Errors). The browser only
 * ever sees "an error occurred in the Server Components render" and a
 * digest; the report carries the message behind it and the same digest.
 */
export const onRequestError: Instrumentation.onRequestError = async (
    err,
    request,
    context,
) => {
    if (process.env.NEXT_RUNTIME !== 'nodejs') return;
    const { reportServerError } = await import('@/lib/server/report-error');
    await reportServerError(err, request.path, context.routePath);
};
