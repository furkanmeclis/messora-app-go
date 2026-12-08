/**
 * The page a made-up workspace address answers (e.g. adana.<base> when no
 * workspace has that sub-domain): a plain 404 that names the problem and
 * links to the shared app host, instead of a sign-in form under a name
 * that belongs to nobody. Self-contained HTML (the proxy answers it before
 * the app renders), in the first panel language of Accept-Language.
 */

import { acceptedLocale, type Locale } from '../i18n/config.ts';

const TEXT = {
    tr: {
        title: 'Bu adreste bir Messora çalışma alanı yok',
        body: 'Adresi doğru yazdığınızdan emin olun. Çalışma alanınıza ortak adresten de girebilirsiniz.',
        action: 'Messora’ya git',
    },
    en: {
        title: 'There is no Messora workspace at this address',
        body: 'Check the address for typos. You can also sign in to your workspace at the shared address.',
        action: 'Go to Messora',
    },
    de: {
        title: 'Unter dieser Adresse gibt es keinen Messora-Workspace',
        body: 'Prüfen Sie die Adresse auf Tippfehler. Sie können sich auch über die gemeinsame Adresse bei Ihrem Workspace anmelden.',
        action: 'Zu Messora',
    },
    fr: {
        title: 'Aucun espace de travail Messora à cette adresse',
        body: 'Vérifiez que l’adresse est correcte. Vous pouvez aussi vous connecter à votre espace de travail depuis l’adresse commune.',
        action: 'Aller sur Messora',
    },
    it: {
        title: 'A questo indirizzo non c’è uno spazio di lavoro Messora',
        body: 'Controlli che l’indirizzo sia scritto correttamente. Può anche accedere al Suo spazio di lavoro dall’indirizzo comune.',
        action: 'Vai a Messora',
    },
    es: {
        title: 'No hay ningún espacio de trabajo de Messora en esta dirección',
        body: 'Compruebe que la dirección sea correcta. También puede iniciar sesión en su espacio de trabajo desde la dirección común.',
        action: 'Ir a Messora',
    },
} as const satisfies Record<
    Locale,
    { title: string; body: string; action: string }
>;

export function preferredLang(acceptLanguage: string | null): Locale {
    return acceptedLocale(acceptLanguage) ?? 'en';
}

function esc(s: string): string {
    return s.replace(/[&<>"']/g, (c) =>
        c === '&'
            ? '&amp;'
            : c === '<'
              ? '&lt;'
              : c === '>'
                ? '&gt;'
                : c === '"'
                  ? '&quot;'
                  : '&#39;',
    );
}

/** The HTML of the page; appUrl is the shared app host's sign-in page. */
export function unknownWorkspacePage(lang: Locale, appUrl: string): string {
    const t = TEXT[lang];
    return `<!doctype html>
<html lang="${lang}"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex">
<title>${esc(t.title)} · Messora</title>
<style>
:root{color-scheme:light dark;--bg:#f4f6fb;--fg:#0b1220;--muted:#5b6479;--card:#fff;--line:#e2e6f0}
@media (prefers-color-scheme:dark){:root{--bg:#0b1220;--fg:#f4f6fb;--muted:#a2a9bb;--card:#141c2f;--line:#232c42}}
body{margin:0;min-height:100vh;display:grid;place-items:center;background:var(--bg);color:var(--fg);font:16px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif;padding:24px;box-sizing:border-box}
main{max-width:440px;text-align:center;background:var(--card);border:1px solid var(--line);border-radius:20px;padding:40px 32px}
svg{width:56px;height:56px}
h1{font-size:22px;line-height:1.3;margin:20px 0 8px}
p{color:var(--muted);margin:0 0 24px}
a{display:inline-block;background:#3b4cca;color:#fff;text-decoration:none;font-weight:600;padding:12px 22px;border-radius:12px}
a:focus-visible{outline:3px solid #5b6bf0;outline-offset:3px}
</style></head>
<body><main>
<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M14 6h36a10 10 0 0 1 10 10v24a10 10 0 0 1-10 10H26l-12 9v-9a10 10 0 0 1-10-10V16A10 10 0 0 1 14 6z" fill="#3b4cca"/><path d="M19 39V24a5 5 0 0 1 10 0v15M29 24a5 5 0 0 1 10 0v15M39 24a5 5 0 0 1 6-4.9" fill="none" stroke="#fff" stroke-width="4.5" stroke-linecap="round"/><circle cx="47" cy="17" r="4" fill="#2dd4a7"/></svg>
<h1>${esc(t.title)}</h1>
<p>${esc(t.body)}</p>
<a href="${esc(appUrl)}">${esc(t.action)}</a>
</main></body></html>`;
}
