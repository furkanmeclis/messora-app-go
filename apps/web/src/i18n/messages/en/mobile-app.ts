/** The mobile app: platform admin pages and the panel's app prompt. */
const mobileApp = {
    nav: {
        versions: 'Versions',
        sourceMaps: 'Source maps',
    },
    platform: { ios: 'iOS', android: 'Android' },
    versions: {
        title: 'App versions',
        description:
            'The newest version in the stores and the oldest one that may still be used. Older apps show an update screen.',
        latest: 'Latest version',
        latestHint: 'The app suggests updating when it is older than this.',
        minimum: 'Minimum version',
        minimumHint:
            'Older apps must update before they can be used. Empty: none.',
        storeUrl: 'Store link',
        messageTr: 'Update message (Turkish)',
        messageEn: 'Update message (English)',
        messageHint: "Optional. Empty: the app's own text.",
        badVersion: 'Write versions like 1.0.1.',
        aboveLatest:
            'The minimum version is newer than the latest version. Every user would be asked for an update that is not in the store yet.',
        impact: '{below} of {total} active devices are older and will have to update.',
        impactUnknown: '{count} devices have not reported their version yet.',
        impactLoading: 'Counting the devices that would have to update…',
        noVersion: 'unknown',
        audited: 'Every change is written to the audit log.',
        updatedAt: 'Last changed {time}.',
        saved: 'App versions saved',
    },
    errors: {
        title: 'App errors',
        description:
            'Errors and crashes the mobile app reported, grouped. Reports are kept for 90 days and hold no message content or personal data.',
        empty: 'No errors reported.',
        search: 'Search errors',
        version: 'Version',
        allPlatforms: 'All platforms',
        allKinds: 'All kinds',
        back: 'App errors',
        saved: 'Error updated',
        columns: {
            error: 'Error',
            kind: 'Kind',
            platforms: 'Platform',
            versions: 'Versions',
            count: 'Reports',
            installs: 'Installations',
            lastSeen: 'Last seen',
            status: 'Status',
        },
        kinds: {
            js_error: 'JavaScript error',
            js_fatal: 'Fatal JavaScript error',
            native_crash: 'Native crash',
            anr: 'Not responding',
        },
        reasons: {
            background_exit: 'Could not close in the background (ended by iOS)',
        },
        detail: {
            firstSeen: 'First seen',
            lastSeen: 'Last seen',
            resolvedIn: 'Resolved in',
            regressionHint:
                'It opens again by itself when a newer version reports it.',
            versions: 'Versions',
            version: 'Version',
            reports: 'Latest reports',
            occurredAt: 'Time',
            reportPeriodEnd: 'Report period ended',
            reportPeriodHint:
                'iOS sends crashes with the end of its reporting period, not the time of the crash: it happened before this. The update is the one that sent the report.',
            update: 'Update',
            device: 'Device',
            locale: 'Language',
            screen: 'Screen',
            signedIn: 'Signed in',
            stack: 'Stack',
            symbolicated: 'Symbolicated',
            notSymbolicated: 'Not symbolicated',
            showRaw: 'Show as sent',
            showSymbolicated: 'Show symbolicated',
            showReadable: 'Show readable',
            crashedThreadEmpty:
                'iOS sent the thread that crashed without frames, so this report does not show where the app was. The other threads were only running at the time.',
            crashedThreadMissing:
                'The report was cut short before the thread that crashed. The threads below were only running at the time.',
            breadcrumbs: 'Steps before the error',
            noBreadcrumbs: 'No steps recorded.',
        },
    },
    sourceMaps: {
        title: 'Source maps',
        description:
            "The builds' JavaScript source maps. Error stacks of a version with a map show the app's own files and lines.",
        token: 'Upload token',
        tokenSet: 'A token ending in {hint} exists (created {time}).',
        tokenUnset: 'No token yet. Create one for the build pipeline (EAS).',
        shownOnce:
            'Copy the token now: it is shown only once. Store it as MESSORA_SOURCEMAP_TOKEN in the build secrets.',
        create: 'Create token',
        rotate: 'Create a new token',
        rotateTitle: 'Replace the upload token?',
        rotateWarning:
            'The current token stops working at once. Builds that use it must get the new one.',
        rotated: 'New upload token created',
        howTo: 'After each build or update, upload its map:',
        uploaded: 'Uploaded maps',
        empty: 'No source maps uploaded yet.',
        build: 'Build',
        size: 'Size',
        uploadedAt: 'Uploaded',
    },
    prompt: {
        title: 'Get the Messora app',
        body: 'Answer your conversations and follow your campaigns on iPhone and iPad.',
        cta: 'App Store',
        dismiss: 'Not now',
    },
    menu: 'Mobile app',
};

export default mobileApp;
