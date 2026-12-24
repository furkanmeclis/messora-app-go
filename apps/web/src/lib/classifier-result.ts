import type { Schemas } from '@/lib/types';

export type FailureReason =
    | 'timeout'
    | 'connection'
    | 'redirect'
    | 'signature'
    | 'path'
    | 'status'
    | 'size'
    | 'json'
    | 'unknown'
    | 'empty';

/** Why a test of the company's service failed; null when it worked. */
export function failureReason(
    r: Pick<
        Schemas['DepartmentClassifierTestResult'],
        'outcome' | 'http_status' | 'answer'
    >,
): FailureReason | null {
    switch (r.outcome) {
        case 'ok':
            return null;
        case 'timeout':
            return 'timeout';
        case 'invalid_json':
            return 'json';
        case 'unknown_department':
            return r.answer?.department ? 'unknown' : 'empty';
        case 'http_error': {
            const s = r.http_status;
            if (s === null) return 'connection';
            // A 2xx is an error only when the body is over the limit.
            if (s >= 200 && s < 300) return 'size';
            if (s >= 300 && s < 400) return 'redirect';
            if (s === 401 || s === 403) return 'signature';
            if (s === 404 || s === 405) return 'path';
            return 'status';
        }
    }
}
