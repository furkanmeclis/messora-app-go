import { ApiError } from '@/api/errors';
import type { MessageKey } from '@/i18n/translate';

const KEYS: Record<string, MessageKey> = {
    same_department: 'departments.transfer.errors.sameDepartment',
    department_archived: 'departments.transfer.errors.departmentArchived',
    department_not_found: 'departments.transfer.errors.departmentNotFound',
    assignee_not_member: 'departments.transfer.errors.assigneeNotMember',
    EXTENSION_NOT_ACTIVE: 'departments.transfer.errors.notActive',
    CONFLICT: 'departments.transfer.errors.conflict',
};

/** The message of a refused transfer's code (unknown: a generic one). */
export function transferErrorKey(code: string): MessageKey {
    return Object.hasOwn(KEYS, code)
        ? KEYS[code]!
        : 'departments.transfer.errors.generic';
}

/**
 * The code of a refused transfer: the detail's code (422 refusals carry
 * it there), else the error's own code; '' for anything not from the API.
 */
export function transferErrorCode(err: unknown): string {
    if (!(err instanceof ApiError)) return '';
    return err.details.find((d) => d.code)?.code ?? err.code;
}
