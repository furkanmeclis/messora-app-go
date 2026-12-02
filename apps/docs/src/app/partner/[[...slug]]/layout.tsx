import type { ReactNode } from 'react';
import { ReferenceLayout } from '@/components/reference';

export default function Layout({ children }: { children: ReactNode }) {
    return <ReferenceLayout section="partner">{children}</ReferenceLayout>;
}
