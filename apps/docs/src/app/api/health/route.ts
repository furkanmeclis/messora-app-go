/** Liveness for the container healthcheck (does not need the API). */
export function GET() {
    return Response.json({ status: 'ok' });
}
