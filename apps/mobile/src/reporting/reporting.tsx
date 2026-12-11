import { usePathname } from 'expo-router';
import { useEffect } from 'react';
import { AppState } from 'react-native';

import { config } from '@/config';
import { useWorkspaces } from '@/workspace/workspaces';

import {
    collectNativeCrashes,
    flushReports,
    setScreen,
    setSignedIn,
} from './reporter';

/**
 * Feeds the reporter what it can't know by itself (the route, whether a
 * session exists, where to send) and sends the queue at launch and on
 * every return to the foreground. Renders nothing.
 */
export function ErrorReporting() {
    const pathname = usePathname();
    const { workspaces, activeId } = useWorkspaces();
    const origin =
        workspaces.find((w) => w.id === activeId)?.origin ??
        `https://${config.defaultHost}`;
    const signedIn = workspaces.some((w) => w.signedIn);

    useEffect(() => {
        if (pathname) setScreen(pathname);
    }, [pathname]);

    useEffect(() => {
        setSignedIn(signedIn);
    }, [signedIn]);

    useEffect(() => {
        void collectNativeCrashes().then(() => flushReports(origin));
        const sub = AppState.addEventListener('change', (s) => {
            if (s === 'active') void flushReports(origin);
        });
        return () => sub.remove();
    }, [origin]);

    return null;
}
