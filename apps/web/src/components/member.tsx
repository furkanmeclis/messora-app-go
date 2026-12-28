'use client';

import { createContext, useContext, type ReactNode } from 'react';

const MemberContext = createContext('');

/** Who is signed in, for choices this browser keeps per person. */
export function MemberProvider({
    id,
    children,
}: {
    id: string;
    children: ReactNode;
}) {
    return <MemberContext value={id}>{children}</MemberContext>;
}

export const useMemberId = () => useContext(MemberContext);
