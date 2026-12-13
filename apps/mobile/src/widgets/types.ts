// The props the app writes for each home-screen widget (WIDGETS.md §3).
// Every string is final: the widget runtime has no Intl, no imports and no
// hooks, so the app formats numbers, dates and plurals before writing.
//
// This file and initial-props.ts are bundled into the widget extension's
// layout registry too, so they import nothing but types.

export type WidgetState = 'ok' | 'signedOut' | 'locked' | 'noAccess' | 'error';

/** Images in the widgets' shared folder (file:// URIs, see assets.ts). */
export type WidgetImages = {
    markLight: string;
    markDark: string;
    markMono: string;
    /** Android only: icons in the muted text colour of each theme. */
    lockLight: string;
    lockDark: string;
    eyeOffLight: string;
    eyeOffDark: string;
    warningLight: string;
    warningDark: string;
    megaphoneLight: string;
    megaphoneDark: string;
};

/** The copy every widget may show, already in the app language. */
export type WidgetCopy = {
    inbox: string;
    campaign: string;
    messora: string;
    unread: string;
    unassigned: string;
    mine: string;
    unreadShort: string;
    unassignedShort: string;
    mineShort: string;
    unreadLine: string;
    unassignedLine: string;
    mineLine: string;
    unassignedMineLine: string;
    allCaughtUp: string;
    noMore: string;
    openInbox: string;
    emptyTitle: string;
    emptyBody: string;
    noCampaignTitle: string;
    noCampaignBody: string;
    readShort: string;
    repliedShort: string;
    signedOutTitle: string;
    signedOutBody: string;
    noAccess: string;
    noAccessCampaigns: string;
    errorTitle: string;
    errorBody: string;
};

/** Shared by every widget. */
export type WidgetBase = {
    v: 1;
    /** What to draw. `locked`: app lock is on, data shows without names. */
    state: WidgetState;
    /** The workspace the data belongs to, shown in the large header. */
    workspace: string;
    /** Deep link for a tap anywhere outside a row (§6). */
    url: string;
    /** "Updated 14:32" / "Son güncelleme 14:32". */
    updated: string;
    /** "Not updated since 14:32", shown by the iOS stale timeline entry. */
    updatedStale: string;
    /** True in the iOS timeline entry 30 minutes after the write. */
    stale: boolean;
    t: WidgetCopy;
    img: WidgetImages;
};

export type Counts = { unread: number; unassigned: number; mine: number };
export type CountTexts = { unread: string; unassigned: string; mine: string };

export type WidgetConversation = {
    id: string;
    /** Contact name; "Contact" / "Kişi" when hidden. */
    name: string;
    /** Two letters for the avatar; "•" when hidden. */
    initials: string;
    /** Avatar fill (white initials). */
    avatar: string;
    /** One line; "New message" / "Yeni mesaj" when hidden. */
    preview: string;
    /** "14:32", "Yesterday", "Mon", "12.11." */
    time: string;
    unread: boolean;
    url: string;
};

export type InboxProps = WidgetBase & {
    counts: Counts;
    /** "99+" above 99. */
    countText: CountTexts;
    countUrl: CountTexts;
    /** False when names and previews are hidden (§8). */
    showContent: boolean;
    /** 0–3 conversations. */
    conversations: WidgetConversation[];
};

export type CampaignStatus =
    'preparing' | 'running' | 'paused' | 'completed' | 'cancelled' | 'failed';

export type CampaignStage = {
    key: 'sent' | 'delivered' | 'read' | 'replied';
    label: string;
    /** "1.248" / "1,248". */
    value: string;
    /** "%92" / "92%". */
    pct: string;
    /** 0–1, for the bar. */
    ratio: number;
};

export type WidgetCampaign = {
    id: string;
    name: string;
    status: CampaignStatus;
    statusLabel: string;
    total: number;
    /** sent, delivered, read, replied, in that order. */
    stages: CampaignStage[];
    /** "of 1,356 recipients" / "1.356 alıcıdan". */
    totalLabel: string;
    /** "Started 09:00" / "Bitti: dün 18:20" (empty when unknown). */
    when: string;
    url: string;
};

export type CampaignProps = WidgetBase & {
    /**
     * Left out when there is none: expo-widgets keeps props in UserDefaults,
     * which can't hold null (NSNull throws and stops the app).
     */
    campaign?: WidgetCampaign;
};

export type GlanceProps = WidgetBase & {
    counts: Counts;
    countText: CountTexts;
    /** "5 unread · 2 unassigned". */
    inline: string;
};
