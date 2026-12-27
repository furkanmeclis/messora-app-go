import type { EmailCodeChallenge } from './use-auth';

/** The server lets a code be sent again after a minute at most. */
const MAX_WAIT = 60;

/**
 * Seconds until the code may be sent again. Never more than a minute, so a
 * phone whose clock is wrong does not lock the button.
 */
export function resendWait(
    challenge: Pick<EmailCodeChallenge, 'resend_at'>,
    now = Date.now(),
): number {
    const left = Math.ceil((Date.parse(challenge.resend_at) - now) / 1000);
    return Number.isFinite(left) ? Math.min(Math.max(left, 0), MAX_WAIT) : 0;
}
