'use client';

import { createContext, useContext } from 'react';
import type { DropMe } from '@/lib/inbox-departments';
import type { Schemas } from '@/lib/types';

export type InboxDepartments = {
    /** The departments the member may pick (all for read_all). */
    departments: Schemas['DepartmentRef'][];
    me: DropMe;
    canTransfer: boolean;
};

const Ctx = createContext<InboxDepartments | null>(null);

/** Departments mode of the inbox; absent outside it. */
export function InboxDepartmentsProvider({
    value,
    children,
}: {
    value: InboxDepartments | null;
    children: React.ReactNode;
}) {
    return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** Departments mode of the inbox, null outside it. */
export function useInboxDepartments(): InboxDepartments | null {
    return useContext(Ctx);
}
