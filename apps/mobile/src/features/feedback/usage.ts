import { usePathname } from 'expo-router';
import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';

import { useApi } from '@/api/use-api';

import { moduleOfPath } from './logic';

const EVERY_MS = 5 * 60_000;

/**
 * Counts how often each module is opened; the numbers go out every few
 * minutes and when the app is left. What is lost is lost.
 */
export function useModuleUsage(on: boolean) {
    const { api } = useApi();
    const path = usePathname();
    const counts = useRef<Record<string, number>>({});
    const last = useRef<string | null>(null);
    useEffect(() => {
        const opened = moduleOfPath(path);
        if (on && opened && opened !== last.current)
            counts.current[opened] = (counts.current[opened] ?? 0) + 1;
        last.current = opened;
    }, [on, path]);
    useEffect(() => {
        if (!on) return;
        const flush = () => {
            const modules = counts.current;
            if (Object.keys(modules).length === 0) return;
            counts.current = {};
            api.POST('/feedback/usage', { body: { modules } }).catch(
                () => undefined,
            );
        };
        const timer = setInterval(flush, EVERY_MS);
        const sub = AppState.addEventListener('change', (s) => {
            if (s !== 'active') flush();
        });
        return () => {
            clearInterval(timer);
            sub.remove();
        };
    }, [on, api]);
}
