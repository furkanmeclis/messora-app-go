'use client';

import { usePathname } from 'next/navigation';

/**
 * Renders its children everywhere except the home page, which says the
 * same thing in its own list (the setup row replaces the setup banner).
 * A client check, so it stays right after client-side navigation.
 */
export function HideOnHome({ children }: { children: React.ReactNode }) {
    return usePathname() === '/' ? null : children;
}
