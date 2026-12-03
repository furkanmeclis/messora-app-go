'use client';

import { useEffect, useRef, useState } from 'react';

/**
 * Cloudflare Turnstile widget for the sign-up and password-reset forms.
 *
 * The widget writes its token into a hidden `cf-turnstile-response` field, so
 * the surrounding form submits it and the server action forwards it to the
 * API. The site key comes from the server at request time (serverConfig,
 * `TURNSTILE_SITEKEY`), threaded down as a prop — not a build-time
 * `NEXT_PUBLIC_` value, so one image serves every deployment. When no site key
 * is set the component renders nothing and no field is added, which keeps
 * local dev and any environment without Turnstile working (the API then also
 * skips verification).
 */

const SCRIPT_SRC =
    'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

declare global {
    interface Window {
        turnstile?: {
            render: (
                el: HTMLElement,
                opts: {
                    sitekey: string;
                    callback: (token: string) => void;
                    'expired-callback'?: () => void;
                    'error-callback'?: () => void;
                    theme?: 'auto' | 'light' | 'dark';
                    appearance?: 'always' | 'execute' | 'interaction-only';
                },
            ) => string;
            remove: (id: string) => void;
        };
    }
}

let scriptPromise: Promise<void> | null = null;

function loadScript(): Promise<void> {
    if (window.turnstile) return Promise.resolve();
    if (scriptPromise) return scriptPromise;
    scriptPromise = new Promise<void>((resolve, reject) => {
        const s = document.createElement('script');
        s.src = SCRIPT_SRC;
        s.async = true;
        s.defer = true;
        s.onload = () => resolve();
        s.onerror = () => {
            scriptPromise = null;
            reject(new Error('turnstile script failed to load'));
        };
        document.head.appendChild(s);
    });
    return scriptPromise;
}

export function Turnstile({ sitekey }: { sitekey?: string }) {
    const ref = useRef<HTMLDivElement>(null);
    const [token, setToken] = useState('');

    useEffect(() => {
        if (!sitekey || !ref.current) return;
        let widgetId: string | undefined;
        let cancelled = false;
        const el = ref.current;
        loadScript()
            .then(() => {
                if (cancelled || !window.turnstile) return;
                widgetId = window.turnstile.render(el, {
                    sitekey,
                    theme: 'auto',
                    callback: (t) => setToken(t),
                    'expired-callback': () => setToken(''),
                    'error-callback': () => setToken(''),
                });
            })
            .catch(() => {
                // Script blocked or unreachable: leave the token empty. The
                // API fails open when Cloudflare itself is unreachable, so a
                // real outage does not lock sign-up/reset; an ad-blocker that
                // only blocks the widget will get CAPTCHA_FAILED, which the
                // form surfaces as a retry-able error.
            });
        return () => {
            cancelled = true;
            if (widgetId && window.turnstile) {
                try {
                    window.turnstile.remove(widgetId);
                } catch {
                    // Already gone.
                }
            }
        };
    }, [sitekey]);

    if (!sitekey) return null;
    return (
        <div>
            <div ref={ref} />
            <input
                type="hidden"
                name="cf-turnstile-response"
                value={token}
                readOnly
            />
        </div>
    );
}
