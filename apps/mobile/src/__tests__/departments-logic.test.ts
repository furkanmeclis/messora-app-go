import { QueryClient } from '@tanstack/react-query';

import { ApiError } from '@/api/errors';
import { qk } from '@/api/keys';
import {
    transferErrorCode,
    transferErrorKey,
} from '@/features/departments/transfer-logic';
import {
    purgeConversation,
    visibleAfterEvent,
} from '@/features/inbox/list-logic';

const me = { id: 'u1', departments: ['d1'], readAll: false };
const ev = (over: Partial<Parameters<typeof visibleAfterEvent>[1]> = {}) => ({
    conversation_id: 'c1',
    department_id: 'd1' as string | null,
    assignee_id: null as string | null,
    routing_state: 'routed',
    ...over,
});

describe('visibleAfterEvent', () => {
    it('drops a conversation moved to another department', () => {
        expect(
            visibleAfterEvent({ id: 'c1' }, ev({ department_id: 'd2' }), me),
        ).toBe(false);
    });

    it('keeps one assigned to me, wherever it is', () => {
        expect(
            visibleAfterEvent(
                { id: 'c1' },
                ev({ department_id: 'd2', assignee_id: 'u1' }),
                me,
            ),
        ).toBe(true);
    });

    it('drops a pending one unless the member reads everything', () => {
        expect(
            visibleAfterEvent(
                { id: 'c1' },
                ev({ routing_state: 'pending' }),
                me,
            ),
        ).toBe(false);
        expect(
            visibleAfterEvent({ id: 'c1' }, ev({ routing_state: 'pending' }), {
                ...me,
                readAll: true,
            }),
        ).toBe(true);
    });

    it('keeps rows of my departments and ignores other conversations', () => {
        expect(visibleAfterEvent({ id: 'c1' }, ev(), me)).toBe(true);
        expect(
            visibleAfterEvent({ id: 'c9' }, ev({ department_id: 'd2' }), me),
        ).toBe(true);
    });

    it('without a department: mine or nobody’s', () => {
        expect(
            visibleAfterEvent({ id: 'c1' }, ev({ department_id: null }), me),
        ).toBe(true);
        expect(
            visibleAfterEvent(
                { id: 'c1' },
                ev({ department_id: null, assignee_id: 'u2' }),
                me,
            ),
        ).toBe(false);
    });
});

describe('purgeConversation', () => {
    it('removes the conversation, its messages and its rows', () => {
        const qc = new QueryClient();
        qc.setQueryData(qk.conversation('w', 'c1'), { id: 'c1' });
        qc.setQueryData(qk.messages('w', 'c1'), { pages: [{ data: [1] }] });
        qc.setQueryData(qk.notes('w', 'c1'), []);
        qc.setQueryData(qk.messages('w', 'c2'), { pages: [{ data: [2] }] });
        qc.setQueryData(qk.conversations('w', { assignee: 'me' }), {
            pages: [{ data: [{ id: 'c1' }, { id: 'c2' }], next: null }],
            pageParams: [undefined],
        });
        purgeConversation(qc, 'w', 'c1');
        expect(qc.getQueryData(qk.conversation('w', 'c1'))).toBeUndefined();
        expect(qc.getQueryData(qk.messages('w', 'c1'))).toBeUndefined();
        expect(qc.getQueryData(qk.notes('w', 'c1'))).toBeUndefined();
        expect(qc.getQueryData(qk.messages('w', 'c2'))).toBeDefined();
        expect(
            qc
                .getQueryData<{ pages: { data: { id: string }[] }[] }>(
                    qk.conversations('w', { assignee: 'me' }),
                )
                ?.pages[0]?.data.map((c) => c.id),
        ).toEqual(['c2']);
    });
});

describe('transferErrorKey', () => {
    it('maps the API codes to messages', () => {
        expect(transferErrorKey('assignee_not_member')).toBe(
            'departments.transfer.errors.assigneeNotMember',
        );
        expect(transferErrorKey('same_department')).toBe(
            'departments.transfer.errors.sameDepartment',
        );
        expect(transferErrorKey('department_archived')).toBe(
            'departments.transfer.errors.departmentArchived',
        );
        expect(transferErrorKey('EXTENSION_NOT_ACTIVE')).toBe(
            'departments.transfer.errors.notActive',
        );
        expect(transferErrorKey('something_else')).toBe(
            'departments.transfer.errors.generic',
        );
    });

    it('reads the code from the error details first', () => {
        const err = new ApiError(422, 'VALIDATION_ERROR', 'x', undefined, [
            { field: 'department_id', code: 'same_department' },
        ]);
        expect(transferErrorCode(err)).toBe('same_department');
        expect(transferErrorCode(new ApiError(409, 'CONFLICT', 'x'))).toBe(
            'CONFLICT',
        );
        expect(transferErrorCode(new Error('x'))).toBe('');
    });
});
