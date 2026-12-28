'use client';

import { createContext, useContext, useState } from 'react';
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
    /** undefined: it could not be read now, what was known stays. */
    value: InboxDepartments | null | undefined;
    children: React.ReactNode;
}) {
    const [known, setKnown] = useState(value ?? null);
    if (value !== undefined && value !== known) setKnown(value);
    return <Ctx.Provider value={known}>{children}</Ctx.Provider>;
}

/** Departments mode of the inbox, null outside it. */
export function useInboxDepartments(): InboxDepartments | null {
    return useContext(Ctx);
}
