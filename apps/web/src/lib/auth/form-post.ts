/**
 * Apple's answer to a sign-in (response_mode=form_post): a form the person's
 * browser posts from Apple's site to our callback.
 */
export type AppleAnswer =
    | { kind: 'denied' }
    | { kind: 'invalid' }
    | { kind: 'code'; code: string; state: string; name?: string };

const text = (form: FormData, key: string) => {
    const v = form.get(key);
    return typeof v === 'string' ? v : '';
};

/** The name Apple hands over once, at the first consent. Not signed. */
function firstConsentName(user: string): string | undefined {
    if (!user) return undefined;
    try {
        const v = JSON.parse(user) as {
            name?: { firstName?: unknown; lastName?: unknown };
        };
        const name = [v.name?.firstName, v.name?.lastName]
            .filter((s): s is string => typeof s === 'string')
            .join(' ')
            .trim()
            .slice(0, 200);
        return name || undefined;
    } catch {
        return undefined;
    }
}

export function readAppleAnswer(form: FormData): AppleAnswer {
    if (form.has('error')) return { kind: 'denied' };
    const code = text(form, 'code');
    const state = text(form, 'state');
    if (!code || !state || code.length > 2048 || state.length > 200)
        return { kind: 'invalid' };
    return {
        kind: 'code',
        code,
        state,
        name: firstConsentName(text(form, 'user')),
    };
}

const escapeHtml = (s: string) =>
    s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/**
 * A page that moves on to `to` at once. The answer to a cross-site form post
 * is not a redirect: browsers apply the posting page's form-action policy to
 * every redirect that follows, and the next stop may be another host (a
 * company's own address).
 */
export function moveOnPage(to: string, label: string): string {
    const url = escapeHtml(to);
    return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="referrer" content="no-referrer"><meta name="viewport" content="width=device-width"><meta name="color-scheme" content="light dark"><meta http-equiv="refresh" content="0;url=${url}"><title>Messora</title></head><body><p><a href="${url}">${escapeHtml(label)}</a></p></body></html>`;
}
