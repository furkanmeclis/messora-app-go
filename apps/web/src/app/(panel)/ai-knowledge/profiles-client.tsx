'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Bot } from 'lucide-react';
import { notify } from '@/components/notify';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import {
    Empty,
    EmptyDescription,
    EmptyHeader,
    EmptyMedia,
    EmptyTitle,
} from '@/components/ui/empty';
import { Segmented } from '@/components/ui/segmented';
import { Spinner } from '@/components/ui/spinner';
import { Switch } from '@/components/ui/switch';
import { useT } from '@/i18n/client';
import type { Schemas } from '@/lib/types';
import { updateProfileAction } from './actions';
import { KIND_ICONS, type Source } from './source-ui';

type Profile = Schemas['KnowledgeProfile'];

/** Which AI profiles answer from the knowledge base, and from what. */
export function ProfilesList({
    profiles,
    sources,
    canManage,
}: {
    profiles: Profile[];
    sources: Source[];
    canManage: boolean;
}) {
    const t = useT();
    if (profiles.length === 0)
        return (
            <Empty className="py-12">
                <EmptyHeader>
                    <EmptyMedia variant="icon">
                        <Bot />
                    </EmptyMedia>
                    <EmptyTitle>{t('knowledge.profiles.empty')}</EmptyTitle>
                    <EmptyDescription>
                        {t('knowledge.profiles.emptyHint')}
                    </EmptyDescription>
                </EmptyHeader>
                <Button asChild variant="outline">
                    <Link href="/ai-profiles">
                        {t('knowledge.profiles.open')}
                    </Link>
                </Button>
            </Empty>
        );
    return (
        <div className="grid gap-3">
            <p className="text-sm text-muted-foreground">
                {t('knowledge.profiles.hint')}
            </p>
            {profiles.map((p) => (
                <ProfileCard
                    key={`${p.id}-${p.enabled}-${p.all_sources}-${p.source_ids.join()}`}
                    profile={p}
                    sources={sources}
                    canManage={canManage}
                />
            ))}
        </div>
    );
}

function ProfileCard({
    profile: p,
    sources,
    canManage,
}: {
    profile: Profile;
    sources: Source[];
    canManage: boolean;
}) {
    const t = useT();
    const router = useRouter();
    const [pending, start] = useTransition();
    const [enabled, setEnabled] = useState(p.enabled);
    const [all, setAll] = useState(p.all_sources);
    const [chosen, setChosen] = useState(p.source_ids);
    const changed =
        enabled !== p.enabled ||
        all !== p.all_sources ||
        (!all && [...chosen].sort().join() !== [...p.source_ids].sort().join());
    const save = () =>
        start(async () => {
            const ok = notify(
                await updateProfileAction(p.id, {
                    enabled,
                    all_sources: all,
                    ...(!all && { source_ids: chosen }),
                }),
            );
            if (ok) router.refresh();
        });
    const off = !canManage || pending;
    return (
        <Card data-testid="knowledge-profile">
            <CardContent className="grid gap-4">
                <div className="flex items-center justify-between gap-3">
                    <label
                        htmlFor={`kb-${p.id}`}
                        className="flex min-w-0 flex-wrap items-center gap-2 font-medium"
                    >
                        <span className="truncate">{p.name}</span>
                        {!p.active && (
                            <Badge variant="outline">
                                {t('knowledge.profiles.paused')}
                            </Badge>
                        )}
                    </label>
                    <Switch
                        id={`kb-${p.id}`}
                        checked={enabled}
                        onCheckedChange={setEnabled}
                        disabled={off}
                        aria-describedby={`kb-${p.id}-state`}
                    />
                </div>
                <p
                    id={`kb-${p.id}-state`}
                    className="-mt-2 text-sm text-muted-foreground"
                >
                    {t(
                        enabled
                            ? 'knowledge.profiles.on'
                            : 'knowledge.profiles.off',
                    )}
                </p>
                {enabled && (
                    <>
                        <Segmented
                            aria-label={t('knowledge.profiles.sources')}
                            value={all ? 'all' : 'some'}
                            className="w-fit"
                            onValueChange={(v) => setAll(v === 'all')}
                            disabled={off}
                            options={[
                                {
                                    value: 'all',
                                    label: t('knowledge.profiles.all'),
                                },
                                {
                                    value: 'some',
                                    label: t('knowledge.profiles.some'),
                                },
                            ]}
                        />
                        {!all && (
                            <ul className="grid gap-2 sm:grid-cols-2">
                                {sources.map((s) => {
                                    const Icon = KIND_ICONS[s.kind];
                                    return (
                                        <li key={s.id}>
                                            <label className="flex items-center gap-2 text-sm">
                                                <Checkbox
                                                    checked={chosen.includes(
                                                        s.id,
                                                    )}
                                                    disabled={off}
                                                    onCheckedChange={(on) =>
                                                        setChosen((c) =>
                                                            on === true
                                                                ? [...c, s.id]
                                                                : c.filter(
                                                                      (x) =>
                                                                          x !==
                                                                          s.id,
                                                                  ),
                                                        )
                                                    }
                                                />
                                                <Icon className="size-4 shrink-0 text-muted-foreground" />
                                                <span className="truncate">
                                                    {s.name}
                                                </span>
                                            </label>
                                        </li>
                                    );
                                })}
                            </ul>
                        )}
                    </>
                )}
                {changed && (
                    <Button
                        className="w-fit"
                        disabled={
                            pending || (enabled && !all && chosen.length === 0)
                        }
                        onClick={save}
                    >
                        {pending && <Spinner />}
                        {t('common.save')}
                    </Button>
                )}
            </CardContent>
        </Card>
    );
}
