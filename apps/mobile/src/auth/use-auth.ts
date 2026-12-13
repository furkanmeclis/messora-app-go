import { useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';

import {
    createApiClient,
    unwrap,
    unwrapEmpty,
    type Schemas,
} from '@/api/client';
import { wsKey } from '@/api/query';
import { clientFor } from '@/api/use-api';
import { useI18n } from '@/i18n/i18n';
import { syncDevice } from '@/notifications/push';
import { widgetsShowWorkspace } from '@/widgets/sync';
import {
    useWorkspaces,
    workspaceId,
    type Workspace,
} from '@/workspace/workspaces';

import type { AppleAnswer } from './apple-button';
import { deviceInput } from './device';
import { sessions } from './session';

export type SignInTarget = { host: string; origin: string };

export type SignInOutcome =
    | { kind: 'signed-in'; workspace: Workspace }
    | { kind: 'mfa'; mfaToken: string };

/** The workspace record of a fresh session. */
export function workspaceFromSession(
    target: SignInTarget,
    s: Schemas['MobileSession'],
): Workspace {
    return {
        id: workspaceId(target.host, s.workspace.id),
        host: target.host,
        origin: target.origin,
        name: s.workspace.name,
        tenantId: s.workspace.id,
        slug: s.workspace.slug,
        logoUrl: s.workspace.logo_url,
        user: { id: s.user.id, name: s.user.name, email: s.user.email },
        signedIn: true,
        addedAt: new Date().toISOString(),
    };
}

/** Public capabilities of a host: Google, Apple, password reset, its workspace. */
export async function fetchCapabilities(target: SignInTarget) {
    const api = createApiClient({ origin: target.origin });
    return (await unwrap(api.GET('/mobile/auth/capabilities'))).data;
}

/**
 * Sign-in, workspace switching and sign-out. Every path ends in
 * `establish`: the tokens go to the keychain, the workspace becomes the
 * active one and the device record learns the push token.
 */
export function useAuthActions() {
    const { add, patch, remove, workspaces } = useWorkspaces();
    const { intl, locale } = useI18n();
    const queryClient = useQueryClient();

    const establish = useCallback(
        async (target: SignInTarget, s: Schemas['MobileSession']) => {
            const ws = workspaceFromSession(target, s);
            await sessions.save(ws.id, s, target.origin);
            add(ws);
            // The push token is best effort: sign-in never fails on it.
            void syncDevice(clientFor(ws, intl), locale).catch(() => undefined);
            // The new active workspace on the home-screen widgets.
            void widgetsShowWorkspace(ws);
            return ws;
        },
        [add, intl, locale],
    );

    const signInWithPassword = useCallback(
        async (
            target: SignInTarget,
            email: string,
            password: string,
            workspace?: string,
        ): Promise<SignInOutcome> => {
            const api = createApiClient({
                origin: target.origin,
                locale: intl,
            });
            const res = await unwrap(
                api.POST('/mobile/auth/login', {
                    body: {
                        email: email.trim(),
                        password,
                        device: await deviceInput(locale),
                        ...(workspace ? { workspace } : {}),
                    },
                }),
            );
            if (res.data.status === 'mfa_required' && res.data.mfa_token)
                return { kind: 'mfa', mfaToken: res.data.mfa_token };
            if (!res.data.session) throw new Error('no session');
            return {
                kind: 'signed-in',
                workspace: await establish(target, res.data.session),
            };
        },
        [establish, intl, locale],
    );

    const completeMfa = useCallback(
        async (
            target: SignInTarget,
            mfaToken: string,
            answer: { code: string } | { recovery_code: string },
        ) => {
            const api = createApiClient({
                origin: target.origin,
                locale: intl,
            });
            const res = await unwrap(
                api.POST('/mobile/auth/login/mfa', {
                    body: {
                        mfa_token: mfaToken,
                        device: await deviceInput(locale),
                        ...answer,
                    },
                }),
            );
            return establish(target, res.data);
        },
        [establish, intl, locale],
    );

    /** A nonce of the server for one sign-in with Apple or Google. */
    const socialNonce = useCallback(
        async (target: SignInTarget, provider: 'apple' | 'google') => {
            const api = createApiClient({
                origin: target.origin,
                locale: intl,
            });
            const res = await unwrap(
                provider === 'apple'
                    ? api.POST('/mobile/auth/apple/nonce')
                    : api.POST('/mobile/auth/google/nonce'),
            );
            return res.data.nonce;
        },
        [intl],
    );

    const finishSocial = useCallback(
        async (
            target: SignInTarget,
            res: Schemas['MobileLoginResult'],
        ): Promise<SignInOutcome> => {
            if (res.status === 'mfa_required' && res.mfa_token)
                return { kind: 'mfa', mfaToken: res.mfa_token };
            if (!res.session) throw new Error('no session');
            return {
                kind: 'signed-in',
                workspace: await establish(target, res.session),
            };
        },
        [establish],
    );

    const signInWithGoogle = useCallback(
        async (target: SignInTarget, idToken: string, nonce: string) => {
            const api = createApiClient({
                origin: target.origin,
                locale: intl,
            });
            const res = await unwrap(
                api.POST('/mobile/auth/google', {
                    body: {
                        id_token: idToken,
                        nonce,
                        device: await deviceInput(locale),
                    },
                }),
            );
            return finishSocial(target, res.data);
        },
        [finishSocial, intl, locale],
    );

    const signInWithApple = useCallback(
        async (target: SignInTarget, answer: AppleAnswer) => {
            const api = createApiClient({
                origin: target.origin,
                locale: intl,
            });
            const res = await unwrap(
                api.POST('/mobile/auth/apple', {
                    body: {
                        id_token: answer.idToken,
                        nonce: answer.nonce,
                        authorization_code: answer.authorizationCode,
                        device: await deviceInput(locale),
                    },
                }),
            );
            return finishSocial(target, res.data);
        },
        [finishSocial, intl, locale],
    );

    /**
     * Opens another workspace of the same account on this installation
     * (its own device record and session); the current one stays signed in.
     */
    const switchToMembership = useCallback(
        async (from: Workspace, tenantId: string) => {
            const known = workspaces.find(
                (w) => w.tenantId === tenantId && w.signedIn,
            );
            if (known) return known;
            const api = clientFor(from, intl);
            const res = await unwrap(
                api.POST('/mobile/auth/switch', {
                    body: { tenant_id: tenantId },
                }),
            );
            return establish(
                { host: from.host, origin: from.origin },
                res.data,
            );
        },
        [establish, intl, workspaces],
    );

    /** Ends this device's session: the device record, tokens and push token. */
    const signOut = useCallback(
        async (ws: Workspace, { forget = false } = {}) => {
            const stored = await sessions.read(ws.id);
            const api = clientFor(ws, intl);
            if (stored?.deviceId) {
                await unwrapEmpty(
                    api.DELETE('/me/devices/{deviceId}', {
                        params: { path: { deviceId: stored.deviceId } },
                    }),
                ).catch(() => undefined);
            }
            queryClient.removeQueries({ queryKey: wsKey(ws.id) });
            if (forget) await remove(ws.id);
            else {
                await sessions.signOut(ws.id);
                patch(ws.id, { signedIn: false });
            }
        },
        [intl, patch, queryClient, remove],
    );

    /** Ends every session of the person in this workspace, then this one. */
    const signOutEverywhere = useCallback(
        async (ws: Workspace) => {
            const api = clientFor(ws, intl);
            const devices = await unwrap(api.GET('/me/devices')).catch(
                () => null,
            );
            for (const d of devices?.data ?? []) {
                if (d.current) continue;
                await unwrapEmpty(
                    api.DELETE('/me/devices/{deviceId}', {
                        params: { path: { deviceId: d.id } },
                    }),
                ).catch(() => undefined);
            }
            await unwrapEmpty(api.DELETE('/me/sessions')).catch(
                () => undefined,
            );
            await signOut(ws);
        },
        [intl, signOut],
    );

    return {
        signInWithPassword,
        completeMfa,
        socialNonce,
        signInWithGoogle,
        signInWithApple,
        switchToMembership,
        signOut,
        signOutEverywhere,
    };
}
