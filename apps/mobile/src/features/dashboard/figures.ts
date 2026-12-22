// The web home has the twin of these rules in apps/web/src/lib/home.ts
// (homeFigures, visibleFigures, figureView): change both.
import type { Schemas } from '@/api/client';
import type { Translate } from '@/i18n/translate';

type OpsPulse = Schemas['OpsPulse'];
type OpsMetric = Schemas['OpsMetric'];

export type FigureKey =
    'inbound' | 'firstResponse' | 'readRate' | 'aiOnly' | 'closed';

/** A trend figure: the last 7 days against the 7 before. */
export type Figure = {
    key: FigureKey;
    value: number;
    previous: number;
    /** Which way is good news. */
    better: 'up' | 'down';
};

/** Figures worth a tile: present and not zero in both periods. */
export function visibleFigures<F extends { value: number; previous: number }>(
    list: readonly (F | null | undefined)[],
): F[] {
    return list.filter(
        (f): f is F => !!f && !(f.value === 0 && f.previous === 0),
    );
}

/**
 * The home's trend figures (at most four): incoming messages, first
 * response, campaign read rate (basis points), and the conversations the AI
 * answered alone, else the closed ones. A figure the member may not read is
 * absent from the pulse and so from the list.
 */
export function homeFigures(p: OpsPulse | undefined): Figure[] {
    if (!p) return [];
    const fig = (
        key: FigureKey,
        m: OpsMetric | undefined,
        better: 'up' | 'down' = 'up',
    ): Figure | undefined =>
        m && { key, value: m.value, previous: m.previous, better };
    const [ai] = visibleFigures([fig('aiOnly', p.ai_only)]);
    return visibleFigures([
        fig('inbound', p.inbound),
        fig('firstResponse', p.first_response_seconds, 'down'),
        fig('readRate', p.campaign_read_rate),
        ai ?? fig('closed', p.closed),
    ]).slice(0, 4);
}

/** A figure as shown: value, change against the period before, tone. */
export type FigureView = {
    value: string;
    /** Absent when the period before had nothing to compare with. */
    change?: string;
    tone: 'good' | 'bad' | 'neutral';
    direction: 'up' | 'down' | 'flat';
};

/**
 * How a figure reads: counts with a signed percentage, the first response
 * as a duration that got faster or slower, the read rate as a percentage
 * with its change in points. Good when it moved the good way.
 */
export function figureView(
    f: Figure,
    t: Translate,
    intl: string,
    duration: (seconds: number) => string,
): FigureView {
    const number = (x: number) => new Intl.NumberFormat(intl).format(x);
    const pct = (x: number) =>
        new Intl.NumberFormat(intl, {
            style: 'percent',
            maximumFractionDigits: 0,
        }).format(x);
    const direction =
        f.value > f.previous ? 'up' : f.value < f.previous ? 'down' : 'flat';
    const tone =
        direction === 'flat'
            ? 'neutral'
            : (direction === 'up') === (f.better === 'up')
              ? 'good'
              : 'bad';
    if (f.key === 'readRate') {
        const points = Math.round((f.value - f.previous) / 100);
        const sign = points > 0 ? '+' : points < 0 ? '−' : '±';
        return {
            value: pct(f.value / 10_000),
            change: t('dashboard.figures.points', {
                points: sign + number(Math.abs(points)),
            }),
            tone: points === 0 ? 'neutral' : tone,
            direction: points === 0 ? 'flat' : direction,
        };
    }
    const ratio =
        f.previous > 0 ? Math.abs(f.value - f.previous) / f.previous : null;
    const change = (moved: (r: number) => string) =>
        ratio === null
            ? undefined
            : direction === 'flat'
              ? t('dashboard.figures.same')
              : moved(ratio);
    if (f.key === 'firstResponse')
        return {
            value: duration(f.value),
            change: change((r) =>
                t(
                    direction === 'down'
                        ? 'dashboard.figures.faster'
                        : 'dashboard.figures.slower',
                    { percent: pct(r) },
                ),
            ),
            tone,
            direction,
        };
    return {
        value: number(f.value),
        change: change((r) => (direction === 'up' ? '+' : '−') + pct(r)),
        tone,
        direction,
    };
}
