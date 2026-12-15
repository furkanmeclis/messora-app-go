'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTransition } from 'react';
import { Users } from 'lucide-react';
import { useConfirm } from '@/components/confirm';
import { notify } from '@/components/notify';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import { useT } from '@/i18n/client';
import { contactAddress } from '@/lib/contact-label';
import type { ContactIdentityConflict } from '@/lib/types';
import {
    dismissIdentityConflictAction,
    mergeIdentityConflictAction,
} from './actions';
import { contactName } from './shared';

/**
 * "May be the same person": contacts WhatsApp suggests are one person
 * (e.g. a number change onto another contact's phone), for a team member
 * to merge or keep apart.
 */
export function IdentityConflictsCard({
    items,
    canUpdate,
}: {
    items: ContactIdentityConflict[];
    canUpdate: boolean;
}) {
    const t = useT();
    const router = useRouter();
    const ask = useConfirm();
    const [pending, startTransition] = useTransition();
    if (items.length === 0) return null;
    const run = (fn: () => Promise<Parameters<typeof notify>[0]>) =>
        startTransition(async () => {
            if (notify(await fn())) router.refresh();
        });

    return (
        <Card>
            <CardHeader>
                <CardTitle className="flex items-center gap-2">
                    <Users className="size-4" /> {t('contacts.conflicts.title')}
                </CardTitle>
                <CardDescription>
                    {t('contacts.conflicts.description')}
                </CardDescription>
            </CardHeader>
            <CardContent>
                <ul className="divide-y">
                    {items.map((x) => {
                        const a = contactName(t, x.contact_a);
                        const b = contactName(t, x.contact_b);
                        return (
                            <li
                                key={x.id}
                                className="flex flex-wrap items-center gap-3 py-2 first:pt-0 last:pb-0"
                            >
                                <div className="min-w-0 flex-1 space-y-1">
                                    <p className="flex flex-wrap gap-x-3">
                                        {[x.contact_a, x.contact_b].map((c) => (
                                            <Link
                                                key={c.id}
                                                href={`/contacts/${c.id}`}
                                                className="font-medium hover:underline"
                                            >
                                                {contactName(t, c)}{' '}
                                                <span className="font-normal text-muted-foreground">
                                                    (
                                                    {contactAddress(c) ||
                                                        t(
                                                            'contacts.conflicts.noPhone',
                                                        )}
                                                    )
                                                </span>
                                            </Link>
                                        ))}
                                    </p>
                                    <p className="text-xs text-muted-foreground">
                                        {x.reason === 'number_change'
                                            ? t(
                                                  'contacts.conflicts.numberChange',
                                                  { a, b },
                                              )
                                            : t(
                                                  'contacts.conflicts.identityConflict',
                                              )}
                                    </p>
                                </div>
                                {canUpdate && (
                                    <div className="flex gap-2">
                                        <Button
                                            size="sm"
                                            disabled={pending}
                                            onClick={async () => {
                                                const ok = await ask({
                                                    title: t(
                                                        'contacts.conflicts.mergeTitle',
                                                    ),
                                                    description: t(
                                                        'contacts.conflicts.mergeConfirm',
                                                        { a, b },
                                                    ),
                                                    confirmLabel: t(
                                                        'contacts.conflicts.merge',
                                                    ),
                                                });
                                                if (ok)
                                                    run(() =>
                                                        mergeIdentityConflictAction(
                                                            x.id,
                                                        ),
                                                    );
                                            }}
                                        >
                                            {t('contacts.conflicts.merge')}
                                        </Button>
                                        <Button
                                            size="sm"
                                            variant="outline"
                                            disabled={pending}
                                            onClick={() =>
                                                run(() =>
                                                    dismissIdentityConflictAction(
                                                        x.id,
                                                    ),
                                                )
                                            }
                                        >
                                            {t('contacts.conflicts.dismiss')}
                                        </Button>
                                    </div>
                                )}
                            </li>
                        );
                    })}
                </ul>
            </CardContent>
        </Card>
    );
}
