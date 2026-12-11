import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Application from 'expo-application';
import * as Linking from 'expo-linking';
import * as StoreReview from 'expo-store-review';
import { Platform } from 'react-native';

/**
 * In-app review (expo-store-review). The system sheet is asked for only
 * after something went well (a reply was sent, a conversation closed, a
 * campaign started), and only for someone who uses the app: installed a
 * week, opened on five days of use, enough good moments, and at most once
 * per version and once every four months. The system rate-limits it again
 * (iOS shows it at most three times a year) and may show nothing.
 * Settings › About has a permanent "Rate the app" row.
 */

export const APP_STORE_ID = '6842808570';
const ANDROID_PACKAGE = 'tech.messora.app';
const KEY = 'messora.review.v1';
const DAY = 24 * 60 * 60 * 1000;

export type ReviewState = {
    firstSeenAt: number;
    /** Starts on distinct days (a rough "days of use"). */
    days: number;
    lastDay: string;
    /** Points: a reply 1, a closed conversation 2, a started campaign 5. */
    score: number;
    lastAskedAt: number | null;
    lastAskedVersion: string | null;
};

export type Moment = 'reply' | 'closed' | 'campaign';

const POINTS: Record<Moment, number> = { reply: 1, closed: 2, campaign: 5 };

export const RULES = {
    minAgeDays: 7,
    minDays: 5,
    minScore: 15,
    gapDays: 120,
} as const;

export function emptyState(now: number): ReviewState {
    return {
        firstSeenAt: now,
        days: 0,
        lastDay: '',
        score: 0,
        lastAskedAt: null,
        lastAskedVersion: null,
    };
}

function dayOf(now: number): string {
    return new Date(now).toISOString().slice(0, 10);
}

/** A start of the app (counts days of use). Pure. */
export function withLaunch(s: ReviewState, now: number): ReviewState {
    const day = dayOf(now);
    return s.lastDay === day ? s : { ...s, days: s.days + 1, lastDay: day };
}

/** Whether the review sheet may be asked for now. Pure. */
export function mayAsk(
    s: ReviewState,
    now: number,
    version: string | null,
): boolean {
    if (now - s.firstSeenAt < RULES.minAgeDays * DAY) return false;
    if (s.days < RULES.minDays || s.score < RULES.minScore) return false;
    if (version && s.lastAskedVersion === version) return false;
    if (s.lastAskedAt !== null && now - s.lastAskedAt < RULES.gapDays * DAY)
        return false;
    return true;
}

function parse(raw: string | null, now: number): ReviewState {
    try {
        const v = raw ? (JSON.parse(raw) as Partial<ReviewState>) : null;
        if (v && typeof v.firstSeenAt === 'number')
            return { ...emptyState(now), ...v };
    } catch {
        // A broken entry starts over.
    }
    return emptyState(now);
}

async function load(now: number) {
    return parse(await AsyncStorage.getItem(KEY).catch(() => null), now);
}

function save(s: ReviewState) {
    return AsyncStorage.setItem(KEY, JSON.stringify(s)).catch(() => undefined);
}

/** Once per start of the app. */
export async function recordLaunch(now = Date.now()) {
    await save(withLaunch(await load(now), now));
}

let asking = false;

/**
 * Something went well. Counts it, and asks for a review when the rules
 * allow, after a short pause so the success is seen first.
 */
export async function noteMoment(moment: Moment, now = Date.now()) {
    const s = await load(now);
    const next = { ...s, score: s.score + POINTS[moment] };
    const version = Application.nativeApplicationVersion;
    if (asking || !mayAsk(next, now, version)) return save(next);
    asking = true;
    try {
        if (!(await StoreReview.isAvailableAsync())) return save(next);
        await save({ ...next, lastAskedAt: now, lastAskedVersion: version });
        await new Promise((r) => setTimeout(r, 1200));
        await StoreReview.requestReview();
    } catch {
        // No sheet: nothing to tell the person.
    } finally {
        asking = false;
    }
}

/** The store page's review form ("Rate the app" in Settings). */
export function reviewUrl(os: string = Platform.OS): string {
    return os === 'ios'
        ? `https://apps.apple.com/app/id${APP_STORE_ID}?action=write-review`
        : `https://play.google.com/store/apps/details?id=${ANDROID_PACKAGE}&showAllReviews=true`;
}

export async function openStoreReview(): Promise<boolean> {
    const native =
        Platform.OS === 'android'
            ? `market://details?id=${ANDROID_PACKAGE}`
            : `itms-apps://apps.apple.com/app/id${APP_STORE_ID}?action=write-review`;
    try {
        await Linking.openURL(native);
        return true;
    } catch {
        return Linking.openURL(reviewUrl())
            .then(() => true)
            .catch(() => false);
    }
}
