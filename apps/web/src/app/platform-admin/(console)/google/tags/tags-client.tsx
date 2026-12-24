'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ExternalLink, Plus, Rocket } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { useT } from '@/i18n/client';
import { tagTypeKey } from '@/lib/google';
import type { Schemas } from '@/lib/types';
import { Refresh } from '../google-ui';
import { AddPixel } from './add-pixel';
import { Guide } from './guide';
import { PublishDialog } from './publish-dialog';

type Data = Schemas['PlatformGoogleTags'];
type Change = Schemas['PlatformGoogleChangeState'];

const CHANGE: Record<
    Exclude<Change, 'none'>,
    'default' | 'secondary' | 'destructive'
> = { added: 'default', updated: 'secondary', deleted: 'destructive' };

export function ChangeBadge({ change }: { change: Change }) {
    const t = useT();
    if (change === 'none') return null;
    return (
        <Badge variant={CHANGE[change]}>
            {t(`google.tags.change.${change}`)}
        </Badge>
    );
}

export function TagsClient({
    data,
    measurementId,
}: {
    data: Data;
    measurementId: string;
}) {
    const t = useT();
    const router = useRouter();
    const [adding, setAdding] = useState(false);
    const [publishing, setPublishing] = useState(false);
    const typeName = (type: string) => {
        const k = tagTypeKey(type);
        return k ? t(`google.tags.types.${k}`) : type;
    };
    const changed = data.changes.length;

    return (
        <div className="grid gap-6">
            <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
                <dl className="flex flex-wrap gap-x-8 gap-y-2 text-sm">
                    <div>
                        <dt className="text-xs text-muted-foreground">
                            {t('google.tags.container')}
                        </dt>
                        <dd className="font-medium" data-testid="gtm-container">
                            {data.container.name}{' '}
                            <span className="font-mono text-xs text-muted-foreground">
                                {data.container.public_id}
                            </span>
                        </dd>
                    </div>
                    <div>
                        <dt className="text-xs text-muted-foreground">
                            {t('google.tags.live')}
                        </dt>
                        <dd className="font-medium" data-testid="gtm-live">
                            {data.live_version ? (
                                <>
                                    {t('google.tags.version', {
                                        id: data.live_version.id,
                                    })}{' '}
                                    <span className="font-normal text-muted-foreground">
                                        {data.live_version.name}
                                    </span>
                                </>
                            ) : (
                                t('google.tags.nothingLive')
                            )}
                        </dd>
                    </div>
                    <div>
                        <dt className="text-xs text-muted-foreground">
                            {t('google.tags.workspace')}
                        </dt>
                        <dd className="font-medium">
                            {data.workspaces.length > 1 ? (
                                <Select
                                    value={data.workspace_id}
                                    onValueChange={(v) =>
                                        router.push(
                                            `/google/tags?workspace=${v}`,
                                        )
                                    }
                                >
                                    <SelectTrigger
                                        size="sm"
                                        aria-label={t('google.tags.workspace')}
                                    >
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {data.workspaces.map((w) => (
                                            <SelectItem key={w.id} value={w.id}>
                                                {w.name}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            ) : (
                                data.workspaces[0]?.name
                            )}
                        </dd>
                    </div>
                </dl>
                <Refresh
                    page="tags"
                    params={{ workspace: data.workspace_id }}
                    fetchedAt={data.fetched_at}
                />
            </div>

            <Guide data={data} />

            <Card
                data-testid="gtm-changes"
                className={changed ? 'ring-2 ring-primary/40' : undefined}
            >
                <CardHeader className="flex flex-wrap items-start justify-between gap-3">
                    <div className="grid min-w-0 flex-1 basis-64 gap-1">
                        <CardTitle className="flex items-center gap-2 text-sm">
                            {t('google.tags.pending')}
                            {changed > 0 && <Badge>{changed}</Badge>}
                        </CardTitle>
                        <p className="text-sm text-muted-foreground">
                            {changed
                                ? t('google.tags.pendingSome')
                                : t('google.tags.pendingNone')}
                        </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                        <Button
                            variant={changed ? 'outline' : 'default'}
                            onClick={() => setAdding(true)}
                            data-testid="gtm-add"
                        >
                            <Plus aria-hidden />
                            {t('google.tags.add.button')}
                        </Button>
                        {changed > 0 && (
                            <Button
                                disabled={data.conflicts > 0}
                                onClick={() => setPublishing(true)}
                                data-testid="gtm-publish"
                            >
                                <Rocket aria-hidden />
                                {t('google.tags.publish.button')}
                            </Button>
                        )}
                    </div>
                </CardHeader>
                {(changed > 0 || data.conflicts > 0) && (
                    <CardContent className="grid gap-3">
                        {data.conflicts > 0 && (
                            <p
                                role="alert"
                                className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm"
                            >
                                {t('google.tags.conflicts')}
                            </p>
                        )}
                        <ChangeList changes={data.changes} />
                    </CardContent>
                )}
            </Card>

            <Section
                title={t('google.tags.list')}
                hint={t('google.tags.guide.tags')}
                count={data.tags.length}
                empty={t('google.tags.noTags')}
                testId="gtm-tags"
            >
                {data.tags.map((x) => (
                    <Item
                        key={x.id}
                        name={x.name}
                        url={x.url}
                        detail={[
                            typeName(x.type),
                            x.triggers.length > 0 &&
                                `${t('google.tags.firesOn')}: ${x.triggers.join(', ')}`,
                        ]
                            .filter(Boolean)
                            .join(' · ')}
                    >
                        {x.paused && (
                            <Badge variant="outline">
                                {t('google.tags.paused')}
                            </Badge>
                        )}
                        <ChangeBadge change={x.change} />
                    </Item>
                ))}
            </Section>
            <div className="grid items-start gap-6 xl:grid-cols-2">
                <Section
                    title={t('google.tags.triggers')}
                    hint={t('google.tags.guide.triggers')}
                    count={data.triggers.length}
                    empty={t('google.tags.noTriggers')}
                    testId="gtm-triggers"
                >
                    {data.triggers.map((x) => (
                        <Item
                            key={x.name}
                            name={x.name}
                            url={x.url}
                            detail={typeName(x.type)}
                        >
                            <ChangeBadge change={x.change} />
                        </Item>
                    ))}
                </Section>
                <Section
                    title={t('google.tags.variables')}
                    hint={t('google.tags.guide.variables')}
                    count={data.variables.length}
                    empty={t('google.tags.noVariables')}
                    testId="gtm-variables"
                >
                    {data.variables.map((x) => (
                        <Item
                            key={`${x.type}:${x.name}`}
                            name={x.name}
                            url={x.url}
                            detail={typeName(x.type)}
                        >
                            <ChangeBadge change={x.change} />
                        </Item>
                    ))}
                </Section>
            </div>
            {data.container.url && (
                <Button
                    asChild
                    variant="link"
                    className="justify-self-start px-0"
                >
                    <a
                        href={data.container.url}
                        target="_blank"
                        rel="noreferrer"
                    >
                        {t('google.tags.open')}
                        <ExternalLink aria-hidden />
                    </a>
                </Button>
            )}

            {adding && (
                <AddPixel
                    data={data}
                    measurementId={measurementId}
                    onClose={() => setAdding(false)}
                />
            )}
            {publishing && changed > 0 && (
                <PublishDialog
                    data={data}
                    onClose={() => setPublishing(false)}
                />
            )}
        </div>
    );
}

export function ChangeList({ changes }: { changes: Data['changes'] }) {
    const t = useT();
    return (
        <ul className="divide-y rounded-xl border text-sm">
            {changes.map((c, i) => (
                <li
                    key={i}
                    className="flex items-center justify-between gap-3 px-3 py-2"
                    data-testid="gtm-change"
                >
                    <span className="min-w-0">
                        <span className="text-xs text-muted-foreground">
                            {t(`google.tags.kind.${c.kind}`)}
                        </span>
                        <span className="block break-words">
                            {c.name || '—'}
                        </span>
                    </span>
                    <ChangeBadge change={c.change} />
                </li>
            ))}
        </ul>
    );
}

function Section({
    title,
    hint,
    count,
    empty,
    testId,
    children,
}: {
    title: string;
    /** What this kind of thing is. */
    hint: string;
    count: number;
    empty: string;
    testId: string;
    children: React.ReactNode;
}) {
    return (
        <Card data-testid={testId}>
            <CardHeader>
                <CardTitle className="text-sm">
                    {title}{' '}
                    <span className="font-normal text-muted-foreground">
                        {count}
                    </span>
                </CardTitle>
                <p className="text-xs text-muted-foreground">{hint}</p>
            </CardHeader>
            <CardContent>
                {count === 0 ? (
                    <p className="text-sm text-muted-foreground">{empty}</p>
                ) : (
                    <ul className="divide-y">{children}</ul>
                )}
            </CardContent>
        </Card>
    );
}

function Item({
    name,
    detail,
    url,
    children,
}: {
    name: string;
    detail: string;
    url?: string;
    children?: React.ReactNode;
}) {
    return (
        <li className="flex items-center justify-between gap-3 py-2 first:pt-0 last:pb-0">
            <span className="min-w-0">
                {url ? (
                    <a
                        href={url}
                        target="_blank"
                        rel="noreferrer"
                        className="font-medium break-words hover:underline"
                    >
                        {name}
                    </a>
                ) : (
                    <span className="font-medium break-words">{name}</span>
                )}
                <span className="block text-xs break-words text-muted-foreground">
                    {detail}
                </span>
            </span>
            <span className="flex shrink-0 gap-1">{children}</span>
        </li>
    );
}
