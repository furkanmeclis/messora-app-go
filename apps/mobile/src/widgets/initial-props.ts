// What a widget shows before the app has written anything (added to the
// home screen right after install): the signed-out screen in English. The
// app replaces it with its own language at its next start.
//
// Bundled into the widget extension's layout registry: imports types only.
import type {
    CampaignProps,
    GlanceProps,
    InboxProps,
    WidgetBase,
    WidgetCopy,
} from './types';

export const englishCopy: WidgetCopy = {
    inbox: 'Inbox',
    campaign: 'Campaign',
    messora: 'Messora',
    unread: 'Unread',
    unassigned: 'Unassigned',
    mine: 'Mine',
    unreadShort: 'unread',
    unassignedShort: 'Unassigned –',
    mineShort: 'Mine –',
    unreadLine: '– unread',
    unassignedLine: '– unassigned',
    mineLine: '– assigned to you',
    unassignedMineLine: '– unassigned · – mine',
    allCaughtUp: 'All caught up',
    noMore: "That's everything",
    openInbox: 'Open inbox',
    emptyTitle: 'All caught up',
    emptyBody: 'New WhatsApp messages show up here.',
    noCampaignTitle: 'No campaigns yet',
    noCampaignBody: 'Start one from the app.',
    readShort: 'read',
    repliedShort: 'replied',
    signedOutTitle: 'Sign in to Messora',
    signedOutBody: 'Your inbox shows up here after you sign in.',
    noAccess: "You don't have access to the inbox.",
    noAccessCampaigns: "You don't have access to campaigns.",
    errorTitle: "Couldn't load",
    errorBody: 'Open Messora to refresh.',
};

const base: WidgetBase = {
    v: 1,
    state: 'signedOut',
    workspace: '',
    url: 'messora://',
    updated: '',
    updatedStale: '',
    stale: false,
    t: englishCopy,
    img: {
        markLight: '',
        markDark: '',
        markMono: '',
        lockLight: '',
        lockDark: '',
        eyeOffLight: '',
        eyeOffDark: '',
        warningLight: '',
        warningDark: '',
        megaphoneLight: '',
        megaphoneDark: '',
    },
};

const noCounts = { unread: 0, unassigned: 0, mine: 0 };
const dashes = { unread: '–', unassigned: '–', mine: '–' };

export const initialInbox: InboxProps = {
    ...base,
    counts: noCounts,
    countText: dashes,
    countUrl: {
        unread: 'messora://',
        unassigned: 'messora://',
        mine: 'messora://',
    },
    showContent: false,
    conversations: [],
};

export const initialCampaign: CampaignProps = { ...base, campaign: null };

export const initialGlance: GlanceProps = {
    ...base,
    counts: noCounts,
    countText: dashes,
    inline: 'Messora',
};
