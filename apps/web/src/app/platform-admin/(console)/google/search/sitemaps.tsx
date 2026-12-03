'use client';

import { useState, useTransition } from 'react';
import { Send } from 'lucide-react';
import { useConfirm } from '@/components/confirm';
import { useFormatDateTime } from '@/components/display-preferences';
import { notify } from '@/components/notify';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useT } from '@/i18n/client';
import type { Schemas } from '@/lib/types';
import { submitSitemapAction } from '../../../google-actions';

/** The sitemaps Search Console knows, and submitting one. */
export function Sitemaps({
    data,
}: {
    data: Schemas['PlatformGoogleSitemaps'];
}) {
    const t = useT();
    const format = useFormatDateTime();
    const ask = useConfirm();
    const [pending, start] = useTransition();
    const known = data.items.some((i) => i.url === data.suggested);
    const [url, setUrl] = useState(known ? '' : data.suggested);
    const submit = async (address: string) => {
        // Asked before the transition: its updates would wait for the answer.
        const ok = await ask({
            title: t('google.search.sitemaps.confirm'),
            description: t('google.search.sitemaps.confirmText', {
                url: address,
                site: data.site.replace(/^sc-domain:/, ''),
            }),
            confirmLabel: t('google.search.sitemaps.submit'),
        });
        if (!ok) return;
        start(async () => {
            if (notify(await submitSitemapAction(address))) setUrl('');
        });
    };
    return (
        <Card data-testid="google-sitemaps">
            <CardHeader>
                <CardTitle className="text-sm">
                    {t('google.search.sitemaps.title')}
                </CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4">
                {data.items.length === 0 && (
                    <p className="text-sm text-muted-foreground">
                        {t('google.search.sitemaps.none')}
                    </p>
                )}
                {data.items.length > 0 && (
                    <ul className="divide-y">
                        {data.items.map((s) => (
                            <li
                                key={s.url}
                                className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3 first:pt-0"
                                data-testid="google-sitemap"
                            >
                                <div className="min-w-0">
                                    <p className="font-mono text-xs break-all">
                                        {s.url}
                                    </p>
                                    <p
                                        className="mt-1 text-xs text-muted-foreground"
                                        suppressHydrationWarning
                                    >
                                        {[
                                            s.submitted_at &&
                                                t(
                                                    'google.search.sitemaps.submittedAt',
                                                    {
                                                        date: format(
                                                            s.submitted_at,
                                                        ),
                                                    },
                                                ),
                                            s.read_at
                                                ? t(
                                                      'google.search.sitemaps.readAt',
                                                      {
                                                          date: format(
                                                              s.read_at,
                                                          ),
                                                      },
                                                  )
                                                : t(
                                                      'google.search.sitemaps.notRead',
                                                  ),
                                        ]
                                            .filter(Boolean)
                                            .join(' · ')}
                                    </p>
                                </div>
                                <div className="flex flex-wrap items-center gap-2">
                                    <Badge
                                        variant={
                                            s.pending ? 'outline' : 'secondary'
                                        }
                                    >
                                        {s.pending
                                            ? t(
                                                  'google.search.sitemaps.pending',
                                              )
                                            : t('google.search.sitemaps.read')}
                                    </Badge>
                                    {s.submitted_urls > 0 && (
                                        <Badge variant="outline">
                                            {t('google.search.sitemaps.urls', {
                                                count: s.submitted_urls,
                                            })}
                                        </Badge>
                                    )}
                                    {s.errors > 0 && (
                                        <Badge variant="destructive">
                                            {t(
                                                'google.search.sitemaps.errors',
                                                { count: s.errors },
                                            )}
                                        </Badge>
                                    )}
                                    {s.warnings > 0 && (
                                        <Badge variant="outline">
                                            {t(
                                                'google.search.sitemaps.warnings',
                                                { count: s.warnings },
                                            )}
                                        </Badge>
                                    )}
                                    <Button
                                        size="sm"
                                        variant="outline"
                                        disabled={pending}
                                        onClick={() => submit(s.url)}
                                    >
                                        {t('google.search.sitemaps.again')}
                                    </Button>
                                </div>
                            </li>
                        ))}
                    </ul>
                )}
                <form
                    className="flex flex-wrap items-end gap-2"
                    onSubmit={(e) => {
                        e.preventDefault();
                        if (url.trim()) submit(url.trim());
                    }}
                >
                    <div className="grid min-w-0 flex-1 basis-64 gap-1.5 sm:max-w-md">
                        <Label htmlFor="sitemap-url">
                            {t('google.search.sitemaps.address')}
                        </Label>
                        <Input
                            id="sitemap-url"
                            type="url"
                            value={url}
                            placeholder={data.suggested}
                            onChange={(e) => setUrl(e.target.value)}
                            data-testid="sitemap-url"
                        />
                    </div>
                    <Button
                        type="submit"
                        disabled={pending || !url.trim()}
                        data-testid="sitemap-submit"
                    >
                        <Send aria-hidden />
                        {t('google.search.sitemaps.submit')}
                    </Button>
                </form>
            </CardContent>
        </Card>
    );
}
