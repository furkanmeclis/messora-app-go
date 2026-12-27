// The files on the passkey domain that let the mobile app use passkeys of
// messora.tech (docs/SIGN_IN.md): Apple's webcredentials and Android's
// get_login_creds. They come from the same environment values as the panel's
// files on app.messora.tech, which open links in the app
// (apps/web/src/lib/app-links.ts). Without the values there is no file (404).

const PACKAGE = /^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z][a-zA-Z0-9_]*)+$/;
const FINGERPRINT = /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/;
// <10-character team ID>.<bundle ID>
const APP_ID = /^[A-Z0-9]{10}\.[a-zA-Z0-9-]+(\.[a-zA-Z0-9-]+)+$/;

const list = (raw) => String(raw ?? '').split(/[\s,]+/).filter(Boolean);

function appleAppSiteAssociation(env) {
  const apps = [...new Set(list(env.MOBILE_APPLE_APP_IDS).filter((v) => APP_ID.test(v)))];
  return apps.length ? { webcredentials: { apps } } : null;
}

function assetLinks(env) {
  const pkg = String(env.MOBILE_ANDROID_PACKAGE ?? '').trim() || 'tech.messora.app';
  const certs = [...new Set(list(env.MOBILE_ANDROID_CERT_SHA256)
    .map((v) => v.replace(/:/g, '').toUpperCase().match(/.{1,2}/g)?.join(':') ?? '')
    .filter((v) => FINGERPRINT.test(v)))];
  if (!PACKAGE.test(pkg) || !certs.length) return null;
  return [{
    relation: ['delegate_permission/common.get_login_creds'],
    target: { namespace: 'android_app', package_name: pkg, sha256_cert_fingerprints: certs },
  }];
}

/** Path → JSON text, or null when it is not configured. */
export function associations(env) {
  const text = (v) => (v ? JSON.stringify(v) : null);
  return {
    '/.well-known/apple-app-site-association': text(appleAppSiteAssociation(env)),
    '/.well-known/assetlinks.json': text(assetLinks(env)),
  };
}
