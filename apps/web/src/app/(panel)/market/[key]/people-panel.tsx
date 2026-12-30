'use client';

import { useState, useTransition } from 'react';
import { Users } from 'lucide-react';
import { notify } from '@/components/notify';
import { Badge } from '@/components/ui/badge';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { useT } from '@/i18n/client';
import type { Schemas } from '@/lib/types';
import { matchPersonAction } from '../actions';

type People = Schemas['ExtensionPeople'];
type Person = Schemas['ExtensionPerson'];

const AUTOMATIC = '__automatic';
const NOBODY = '__nobody';

/** The third party's people and the members they are: by e-mail address,
 * until somebody chooses. */
export function PeoplePanel({
    extensionKey,
    initial,
    connected,
    members,
}: {
    extensionKey: string;
    initial: People;
    connected: boolean;
    /** null: the viewer may not see the members. */
    members: { id: string; name: string }[] | null;
}) {
    const t = useT();
    const [people, setPeople] = useState(initial.people);
    const [pending, start] = useTransition();
    const choose = (p: Person, v: string) =>
        start(async () => {
            const r = await matchPersonAction(extensionKey, {
                connection_id: p.connection_id,
                external_id: p.external_id,
                automatic: v === AUTOMATIC,
                ...(v !== AUTOMATIC && v !== NOBODY && { user_id: v }),
            });
            if (notify(r) && r.ok) setPeople(r.data.people);
        });
    return (
        <Card data-testid="extension-people">
            <CardHeader>
                <CardTitle className="flex items-center gap-2">
                    <Users className="size-4 text-primary" />
                    {initial.label}
                </CardTitle>
                {initial.help && (
                    <CardDescription>{initial.help}</CardDescription>
                )}
            </CardHeader>
            <CardContent>
                {people.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                        {t(
                            connected
                                ? 'market.manage.people.empty'
                                : 'market.manage.people.disconnected',
                        )}
                    </p>
                ) : (
                    <ul className="divide-y rounded-lg border">
                        {people.map((p) => (
                            <li
                                key={`${p.connection_id}/${p.external_id}`}
                                className="grid items-center gap-x-3 gap-y-2 p-3 text-sm sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]"
                            >
                                <div className="min-w-0">
                                    <p className="truncate font-medium">
                                        {p.name}
                                    </p>
                                    <p className="truncate text-xs text-muted-foreground">
                                        {p.email}
                                    </p>
                                </div>
                                {members ? (
                                    <Select
                                        value={
                                            !p.manual
                                                ? AUTOMATIC
                                                : (p.user_id ?? NOBODY)
                                        }
                                        disabled={pending}
                                        onValueChange={(v) => choose(p, v)}
                                    >
                                        <SelectTrigger
                                            size="sm"
                                            className="w-full"
                                            aria-label={t(
                                                'market.manage.people.member',
                                                { name: p.name },
                                            )}
                                        >
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value={AUTOMATIC}>
                                                {!p.manual && p.user_name
                                                    ? t(
                                                          'market.manage.people.byEmail',
                                                          { name: p.user_name },
                                                      )
                                                    : t(
                                                          p.manual
                                                              ? 'market.manage.people.automatic'
                                                              : 'market.manage.people.unmatched',
                                                      )}
                                            </SelectItem>
                                            <SelectItem value={NOBODY}>
                                                {t(
                                                    'market.manage.people.nobody',
                                                )}
                                            </SelectItem>
                                            {members.map((m) => (
                                                <SelectItem
                                                    key={m.id}
                                                    value={m.id}
                                                >
                                                    {m.name}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                ) : (
                                    <Badge
                                        variant="secondary"
                                        className="justify-self-start sm:justify-self-end"
                                    >
                                        {p.user_name ??
                                            t('market.manage.people.nobody')}
                                    </Badge>
                                )}
                            </li>
                        ))}
                    </ul>
                )}
            </CardContent>
        </Card>
    );
}
