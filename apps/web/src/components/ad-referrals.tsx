'use client';

import { ExternalLink, Megaphone } from 'lucide-react';
import { useState } from 'react';
import { useFormatDateTime } from '@/components/display-preferences';
import { useT } from '@/i18n/client';
import type { Schemas } from '@/lib/types';

type Referral = Schemas['ContactReferral'];

/** Meta sends https links; anything else is not shown or opened. */
export function safeHttps(url: string): string | null {
    return /^https:\/\//i.test(url) ? url : null;
}

/**
 * The click-to-WhatsApp ads a contact came from ("Came from ad: <headline>"),
 * newest first, each with the ad thumbnail and a link to the ad. Renders
 * nothing for a contact that did not come from an ad.
 */
export function AdReferrals({
    referrals,
    limit = 3,
}: {
    referrals: Referral[] | undefined;
    limit?: number;
}) {
    const t = useT();
    const formatDateTime = useFormatDateTime();
    if (!referrals || referrals.length === 0) return null;
    return (
        <ul className="space-y-2" data-testid="ad-referrals">
            {referrals.slice(0, limit).map((r) => {
                const thumb = safeHttps(r.thumbnail_url || r.image_url);
                const link = safeHttps(r.source_url);
                return (
                    <li
                        key={r.id}
                        className="flex gap-3 rounded-md border p-2 text-sm"
                    >
                        <AdThumb
                            src={thumb}
                            alt={t('contacts.detail.ad.image')}
                        />
                        <div className="min-w-0 space-y-0.5">
                            <p className="font-medium break-words">
                                {r.headline
                                    ? t('contacts.detail.ad.title', {
                                          headline: r.headline,
                                      })
                                    : t('contacts.detail.ad.titleNoHeadline')}
                            </p>
                            {r.body && (
                                <p className="line-clamp-2 text-muted-foreground">
                                    {r.body}
                                </p>
                            )}
                            <p className="text-xs text-muted-foreground">
                                {formatDateTime(r.created_at)}
                            </p>
                            {link && (
                                <a
                                    href={link}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
                                >
                                    <ExternalLink className="size-3" />
                                    {t('contacts.detail.ad.open')}
                                </a>
                            )}
                        </div>
                    </li>
                );
            })}
        </ul>
    );
}

/** The ad image; the megaphone when there is none or it does not load. */
function AdThumb({ src, alt }: { src: string | null; alt: string }) {
    const [failed, setFailed] = useState(false);
    if (src && !failed)
        return (
            // eslint-disable-next-line @next/next/no-img-element -- Meta CDN image of unknown size; the page CSP allows Meta hosts only
            <img
                src={src}
                alt={alt}
                width={56}
                height={56}
                loading="lazy"
                referrerPolicy="no-referrer"
                onError={() => setFailed(true)}
                className="size-14 shrink-0 rounded object-cover"
            />
        );
    return (
        <span className="flex size-14 shrink-0 items-center justify-center rounded bg-muted text-muted-foreground">
            <Megaphone className="size-5" />
        </span>
    );
}
