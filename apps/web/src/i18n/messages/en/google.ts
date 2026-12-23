const google = {
    nav: {
        analytics: 'Analytics',
        conversions: 'Conversions',
        search: 'Search Console',
        tags: 'Tag Manager',
        settings: 'Google',
    },
    common: {
        breakdown: 'Broken down by',
        refresh: 'Read again',
        updated: 'From Google at {time}',
        settings: 'Connection settings',
        all: 'Show all {count}',
        less: 'Show less',
        filter: 'Filter',
        noMatch: 'Nothing matches.',
        none: 'Nothing in this period.',
        asTable: 'Show as a table',
        day: 'Day',
        presets: 'Period',
        lastDays: '{count} days',
        before: '{value} in the {count} days before',
        noBefore: 'Nothing in the {count} days before',
        synced: 'Stored figures, synced {time}',
        notSynced: 'Stored figures, not synced yet',
        syncNow: 'Sync with Google now',
        syncRequested: 'The sync starts within a minute.',
        allTime: 'All',
    },
    notConnected: {
        title: 'Not connected to Google yet',
        analytics:
            'Add the service account and the GA4 property id to see who visits the website.',
        search_console:
            'Add the service account and the Search Console property to see how the website does in Google Search.',
        tag_manager:
            'Add the service account and the Tag Manager container to see and change the website’s tags.',
        action: 'Connect Google',
    },
    failed: {
        title: 'Google did not give the data',
    },
    analytics: {
        title: 'Analytics',
        description:
            'Visitors of the public website, from Google Analytics. The panels themselves are not tracked.',
        visitors: 'Visitors',
        newVisitors: '{value} of them new',
        sessions: 'Sessions',
        pageViews: 'Page views',
        keyEvents: 'Key events',
        engagement: 'Engaged sessions',
        engagementInfo:
            'Sessions longer than 10 seconds, with a key event or with at least two pages.',
        duration: 'Average session',
        perDay: '{metric} per day',
        zone: 'Days in the {zone} time zone.',
        today: 'Today’s figures are incomplete; Google fills them in during the day.',
        thresholded:
            'Google hides rows about very few people, so the lists can be shorter than the totals.',
        since: {
            title: 'Analytics has been counting since {date}',
            description:
                'The connection works. Days with data so far: {count}. The comparison with the period before appears once enough days have passed.',
        },
        sources: 'Sources',
        source: 'Source / medium',
        campaigns: 'Campaigns',
        campaign: 'Campaign',
        noCampaigns:
            'No visits with a campaign. Add utm_campaign to the links of your ads and posts.',
        pages: 'Pages',
        page: 'Page',
        events: 'Events',
        event: 'Event',
        count: 'Count',
        keyEvent: 'Key event',
        channels: 'Channels',
        channel: 'Channel',
        landingPages: 'Landing pages',
        landingPage: 'Landing page',
        countries: 'Countries',
        country: 'Country',
        devices: 'Devices',
        device: 'Device',
        visitorsSummed:
            'The visitors of each day added up: someone who came on two days counts twice.',
        empty: {
            title: 'The connection works, but there is no data for this period',
            description:
                'Visits are counted once the website loads the tag and the visitor accepts analytics cookies. Google adds them to the reports after a few hours, for a new property after a day or two; the last 30 minutes appear above right away.',
            live: 'There are visitors on the website now. Google adds them to the reports after a few hours, for a new property after a day or two.',
        },
        live: {
            title: 'Right now',
            visitors: 'visitors in the last 30 minutes',
            minutes: 'Visitors per minute, the last 30 minutes',
            ago: '{count} min ago',
            now: 'now',
            pages: 'Pages they are on',
            countries: 'Countries',
            events: 'Events',
            nobody: 'Nobody is on the website at the moment.',
            failed: 'The live figures could not be read.',
        },
    },
    conversions: {
        title: 'Conversions',
        description:
            'Which campaigns bring sign-ups and first payments. From Messora’s own records, not from Google.',
        signups: 'Sign-ups',
        payments: 'First payments',
        value: 'First payment amount',
        touch: {
            label: 'Which visit counts',
            last: 'Last visit',
            first: 'First visit',
        },
        campaigns: 'Campaigns',
        campaign: 'Campaign and source',
        noCampaign: 'No campaign',
        empty: 'No sign-up or first payment in this period.',
        note: 'A sign-up counts once its e-mail address is confirmed, on the day of the sign-up; a first payment on the day it was paid. Amounts are without VAT. Test payments, card payments refunded in full and companies opened by an admin do not count. Days are in Istanbul time.',
        switches: {
            title: 'Switches',
            description:
                'Turn a part of the conversion measurement off at once, without a deploy. Every change is in the audit log.',
            ads: 'Google Ads conversions',
            adsText:
                'Sign-ups keep the ad click ID (gclid, gbraid, wbraid, fbclid) of visitors who allowed marketing cookies, and the files below can be downloaded. Off: no new click ID is stored and the files are refused; the campaign and the source are still recorded.',
            events: 'Sign-up event in Google Analytics',
            eventsText:
                'Sign-ups keep the Analytics IDs of visitors who allowed analytics cookies, and the server sends one sign_up event. Off: no new ID is stored and nothing is sent; IDs already stored are still deleted after 48 hours.',
        },
        ads: {
            title: 'Import into Google Ads',
            description:
                'Only conversions of people who allowed marketing cookies on the website and clicked a Google ad in the last 90 days. The file names no person and no company.',
            signups: 'Sign-ups in the file: {count}',
            first_payments: 'First payments in the file: {count}',
            name: 'Conversion action in Google Ads: {name}',
            download: 'Download CSV',
            hint: 'Create two conversion actions with these names in Google Ads and upload the file in Data Manager. Google does not count a conversion again when it is uploaded twice. Every download is in the audit log.',
            switchedOff:
                'Switched off: no file can be downloaded and no new click ID is stored.',
        },
        analytics: {
            title: 'Sign-up event in Google Analytics',
            sent: '{count} of this period’s {total} sign-ups were sent to Analytics.',
            off: 'Not sent: the measurement ID or the API secret is missing.',
            hint: 'The server sends one sign_up event for each completed sign-up, only for people who allowed analytics cookies on the website. Analytics therefore shows fewer than this page.',
            switchedOff: 'Switched off: nothing is sent to Analytics.',
        },
    },
    search: {
        title: 'Search Console',
        description:
            'How {site} does in Google Search, and which of its pages are indexed.',
        descriptionShort:
            'How the website does in Google Search, and which of its pages are indexed.',
        tabs: {
            results: 'Search results',
            index: 'Index status',
        },
        clicks: 'Clicks',
        impressions: 'Impressions',
        ctr: 'Click rate',
        position: 'Average position',
        positionInfo:
            'The place in the results, 1 being the first; lower is better.',
        perDay: '{metric} per day',
        positionPerDay: 'Average position per day (1 at the top)',
        incomplete: 'Figures from {date} on are not final yet.',
        queries: 'Queries',
        query: 'Query',
        pages: 'Pages',
        page: 'Page',
        hidden: 'Google leaves out rare queries, so the list adds up to less than the total.',
        empty: {
            title: 'Not seen in Google Search in this period',
            description:
                'Google reports after one or two days. Choose a longer period, or check under Index status whether the pages are indexed.',
        },
        countries: 'Countries',
        country: 'Country',
        devices: 'Devices',
        device: 'Device',
        deviceNames: {
            desktop: 'Desktop',
            mobile: 'Mobile',
            tablet: 'Tablet',
        },
        openDetail: 'Show its history',
        openPage: 'Open the page',
        detail: {
            query: 'Search query',
            page: 'Page in search',
            back: 'Search results',
            queryDescription:
                'How “{query}” did in Google Search, from the stored days.',
            pageDescription:
                'How {page} did in Google Search, from the stored days.',
            rankingPages: 'Pages shown for it',
            queries: 'Queries it is shown for',
            notStored: {
                title: 'Nothing stored yet',
                description:
                    'Search figures are stored every night at 00:00 UTC; the first sync starts within a minute of connecting. Look again in a few minutes.',
            },
            empty: {
                title: 'No impressions in this period',
                description:
                    'Choose a longer period, or “All” for every stored day.',
            },
        },
        sitemaps: {
            title: 'Sitemaps',
            none: 'No sitemap is submitted. Submitting one helps Google find the pages.',
            address: 'Sitemap address',
            submit: 'Submit',
            again: 'Submit again',
            submitted: 'The sitemap is submitted. Google reads it soon.',
            confirm: 'Submit the sitemap to Google?',
            confirmText:
                'Google Search Console gets {url} for the property {site}.',
            pending: 'Waiting for Google',
            read: 'Read',
            errors: '{count} errors',
            warnings: '{count} warnings',
            urls: '{count} pages',
            submittedAt: 'Submitted {date}',
            readAt: 'Read by Google {date}',
            notRead: 'Not read by Google yet',
        },
        index: {
            title: 'Index status of the pages',
            description:
                'The pages of the sitemap and what Google says about each. Google allows {limit} checks a day; every page is checked once a day.',
            refresh: 'Check now',
            requested:
                'The check starts within a minute. Pages checked in the last hour are skipped.',
            queued: 'The check starts within a minute.',
            running: 'Pages are being checked.',
            finished: 'Last check {date}',
            quota: '{used} of {limit} checks used today',
            failed: 'The last check stopped',
            indexed: 'Indexed',
            not_indexed: 'Not indexed',
            problem: 'Error',
            waiting: 'Not checked',
            page: 'Page',
            status: 'Status',
            reason: 'Google says',
            crawled: 'Last crawled',
            checked: 'Checked',
            never: 'Never',
            inspect: 'Check this page',
            inspected: 'The page is checked.',
            open: 'Open in Search Console',
            canonical: 'Google shows {url} instead',
            none: 'No pages yet. They appear after the first check has read the sitemap.',
        },
        reasons: {
            indexed: 'Submitted and indexed',
            indexedUnsubmitted: 'Indexed, not in the sitemap',
            indexedBlocked: 'Indexed although robots.txt blocks it',
            unknown: 'Google does not know the page yet',
            discovered: 'Found, not crawled yet',
            crawled: 'Crawled, left out of the index for now',
            redirect: 'Redirects to another page',
            notFound: 'Not found (404)',
            soft404: 'Looks like an empty page (soft 404)',
            serverError: 'Server error (5xx)',
            redirectError: 'Redirect error',
            noindex: 'Left out on purpose (noindex)',
            robots: 'Blocked by robots.txt',
            alternate: 'Another version of an indexed page',
            duplicate: 'Duplicate without a chosen main page',
            otherCanonical: 'Duplicate; Google chose another main page',
        },
    },
    tags: {
        title: 'Tag Manager',
        description:
            'The public website’s container for pixels. Changes go to a draft and become live when you publish them.',
        container: 'Container',
        live: 'Live version',
        version: 'Version {id}',
        nothingLive: 'Nothing published yet',
        workspace: 'Workspace',
        open: 'Open in Tag Manager',
        pending: 'Waiting to be published',
        pendingNone: 'No changes. What you see below is published.',
        pendingSome:
            'These changes are in the draft only; the website does not load them yet.',
        guide: {
            title: 'How it works',
            intro: 'Tag Manager loads the small codes of ad networks (pixels) on the public website. Visits are counted by Analytics, not here.',
            done: 'Done',
            todo: 'To do',
            check: 'Check yourself',
            steps: {
                connected: {
                    title: 'Connect the container',
                    text: 'This panel reads and changes {name} ({id}).',
                },
                website: {
                    title: 'Load it on the website',
                    text: 'GTM_ID must be {id} on the website’s server. The panel cannot see this. The container loads only for visitors who accept marketing cookies.',
                },
                tag: {
                    title: 'Add a pixel',
                    text: 'Add the pixel of the network you advertise on. Its id is in that network’s ads account.',
                },
                published: {
                    title: 'Publish',
                    text: 'A new tag stays a draft until you press Publish. For networks other than Google, have the website’s developer allow the network and add it to the cookie policy first.',
                },
            },
            blocked:
                'These tags do nothing on the website, which counts visits with its own Google tag: {names}. You can remove them in Tag Manager.',
            tags: 'A code that runs on the website.',
            triggers:
                'When a tag runs, for example after the contact form is sent.',
            variables:
                'Values that tags and triggers use, such as the page address.',
            connect: {
                title: 'To do in Google',
                account:
                    'In Google Cloud, switch on the Tag Manager API, create a service account and download its JSON key.',
                container:
                    'In Tag Manager, create a container of the type Web for the public website.',
                access: 'In Tag Manager → Admin → User management, add the service account’s address with the container permission “Publish”.',
                ids: 'Enter the key and the account and container numbers in Platform settings → Google. They are the two numbers in Tag Manager’s address, not GTM-….',
            },
        },
        conflicts:
            'The workspace conflicts with a newer version. Solve the conflicts in Tag Manager, then publish.',
        list: 'Tags',
        triggers: 'Triggers',
        variables: 'Variables',
        name: 'Name',
        type: 'Type',
        firesOn: 'Fires on',
        paused: 'Paused',
        noTags: 'No tags yet. Add a pixel to start.',
        noTriggers:
            'No triggers of your own. “All Pages” and the consent triggers are built in.',
        noVariables: 'No variables.',
        change: {
            added: 'New',
            updated: 'Changed',
            deleted: 'Removed',
        },
        kind: {
            tag: 'Tag',
            trigger: 'Trigger',
            variable: 'Variable',
            folder: 'Folder',
            misc: 'Other',
        },
        types: {
            googtag: 'Google tag',
            gaawe: 'GA4 event',
            awct: 'Google Ads conversion',
            sp: 'Google Ads remarketing',
            gclidw: 'Conversion linker',
            html: 'Custom HTML',
            img: 'Custom image',
            built_in: 'Built in',
            v: 'Value from the website',
            customEvent: 'Website event',
        },
        add: {
            button: 'Add a pixel',
            title: 'Add a pixel',
            description:
                'The tag goes to the draft of {container}. The website loads it after you publish.',
            added: 'The tag is in the draft. Publish it to make it live.',
            template: 'Template',
            templates: {
                ga4: 'Google Analytics 4',
                google_ads: 'Google Ads conversion',
                meta_pixel: 'Meta Pixel',
                linkedin: 'LinkedIn Insight',
                tiktok: 'TikTok Pixel',
            },
            hints: {
                ga4: 'Counts visits on every page.',
                google_ads: 'Reports a conversion to your ads.',
                meta_pixel: 'Facebook and Instagram ads.',
                linkedin: 'LinkedIn ads.',
                tiktok: 'TikTok ads.',
            },
            ids: {
                ga4: 'Measurement id',
                google_ads: 'Conversion id',
                meta_pixel: 'Pixel id',
                linkedin: 'Partner id',
                tiktok: 'Pixel id',
            },
            ga4Warning:
                'The Messora website counts visits with its own tag and blocks GA4 tags of the container, so this one does nothing there.',
            label: 'Conversion label',
            value: 'Value (optional)',
            currency: 'Currency',
            event: 'Website event',
            eventOptional: 'Website event (optional)',
            eventHint:
                'The event’s name in the dataLayer. The website sends generate_lead (contact form) and sign_up_click.',
            eventHintOptional:
                'Leave it empty to run on every page. The website sends generate_lead (contact form) and sign_up_click.',
            pixelEvent: {
                meta_pixel: 'Meta event',
                tiktok: 'TikTok event',
                linkedin: 'LinkedIn conversion id',
            },
            name: 'Tag name (optional)',
            consent:
                'The pixel waits for the visitor’s consent to marketing cookies. Before you publish, the website must allow the network’s addresses (server/tags.mjs) and name it in the cookie policy.',
            consentGoogle:
                'The tag follows the visitor’s cookie choice (Consent Mode). The website can also report Google Ads conversions itself; use one of the two, or they count twice.',
            submit: 'Add to the draft',
            errors: {
                required: 'This is needed.',
                format: 'This does not look right. Example: {example}',
                formatPlain: 'This does not look right.',
            },
        },
        publish: {
            button: 'Publish',
            title: 'Publish to the website?',
            description:
                'Every visitor of the website gets these changes at once. An earlier version can be published again in Tag Manager.',
            name: 'Version name (optional)',
            notes: 'Notes (optional)',
            confirm: 'Type {id} to confirm',
            submit: 'Publish now',
            published: 'Version {version} is live.',
        },
    },
    settings: {
        title: 'Google',
        description:
            'The public website’s Google accounts: Analytics, Search Console and Tag Manager. One service account reads all three.',
        saved: 'The Google settings are saved.',
        save: 'Save',
        account: 'Service account',
        accountNone:
            'No service account yet. Create one in Google Cloud, download its JSON key and give its address access in each product below.',
        accountPanel: 'Saved here, encrypted.',
        accountEnvironment: 'From the server’s environment.',
        accountBroken: 'The key cannot be used: {detail}',
        project: 'Project {id}',
        key: 'JSON key',
        keyReplace: 'Replace the JSON key',
        keyHint:
            'Paste the whole file or choose it. It is stored encrypted and never shown again.',
        keyPlaceholder: 'Paste the contents of the key file',
        keyInvalid: 'This is not a service account’s JSON key.',
        remove: 'Remove the key',
        removeText:
            'The pages stop working, unless the server’s environment has a key.',
        source: {
            panel: 'Saved here',
            environment: 'From the environment',
            none: 'Not set',
        },
        environmentHint:
            'The server’s environment sets this; a value here goes before it. Empty the field to go back.',
        property: 'GA4 property id',
        propertyHint:
            'The number under Admin → Property details. The service account needs the Viewer role.',
        measurement: 'Measurement id',
        measurementHint:
            'G-…, from the data stream. The sign-up event needs it and it is offered when you add a tag; the reports do not need it.',
        signups: 'Sign-up event for Analytics',
        signupsText:
            'Sends completed sign-ups to Analytics as the sign_up event, only for people who allowed analytics cookies on the website and without naming a person or a company. It also needs the measurement ID above.',
        secret: 'API secret',
        secretReplace: 'Replace the API secret',
        secretHint:
            'Analytics → Admin → Data streams → the website’s stream → Measurement Protocol API secrets. Stored encrypted and never shown again. Google seems to accept a wrong secret too: check in Analytics that the event arrives.',
        secretRemove: 'Remove the secret',
        secretRemoveText:
            'Sign-ups are no longer sent to Analytics, unless the server’s environment has a secret.',
        site: 'Property',
        siteHint:
            'sc-domain:example.com for a domain, or https://example.com/ for an address. The service account needs full access to submit sitemaps.',
        gtmAccount: 'Account id',
        gtmContainer: 'Container id',
        gtmHint:
            'The two numbers in Tag Manager’s address: accounts/…/containers/… (not GTM-…). The service account needs the Publish permission.',
        test: 'Test the connection',
        testOk: 'Connected: {detail}',
        testFailed: 'Not connected',
        unsaved: 'Save first; the test uses the saved values.',
        ready: 'Set up, not tested',
        verified: 'Connection works',
        broken: 'Connection error',
        checkedAt: 'Last answer: {time}',
        answered: 'Google answered.',
        notReady: 'Incomplete',
    },
};
export default google;
