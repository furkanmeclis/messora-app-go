import type { Metadata } from 'next';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import { api } from '@/lib/server/api';
import { can, requirePermission } from '@/lib/server/auth';
import Link from 'next/link';
import { ArrowRight, Webhook } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { PhoneNumber, Schemas, WhatsAppAccount } from '@/lib/types';
import { getT } from '@/i18n/server';
import { PageHeading } from '../../panel-header';
import {
    AccountList,
    ConnectAccountDialog,
    PhoneNumberTable,
} from './channels-client';
import { PhoneAppNumbers } from './phone-app';
import { SendCapacity } from './send-capacity';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('channels.title') };
}

export default async function ChannelsPage() {
    const me = await requirePermission('channels.read');
    const manage = can(me, 'channels.manage');
    const t = await getT();
    const [accounts, numbers, partnerNumbers, queue] = await Promise.all([
        api<WhatsAppAccount[]>('/channels/accounts').then((r) => r.data),
        api<PhoneNumber[]>('/channels/phone-numbers').then((r) => r.data),
        // Notification mode belongs to providers (the partner feature);
        // other workspaces get 403 and see no column.
        can(me, 'partner.read')
            ? api<Schemas['PartnerNumber'][]>('/partner/numbers')
                  .then((r) => r.data)
                  .catch(() => null)
            : Promise.resolve(null),
        // The send capacity of numbers with campaigns (it was on the home);
        // the same permission as the campaigns it describes.
        can(me, 'campaigns.read')
            ? api<Schemas['CampaignQueueNumber'][]>('/campaigns/queue')
                  .then((r) => r.data)
                  .catch(() => [])
            : Promise.resolve([]),
    ]);
    const modes = partnerNumbers
        ? Object.fromEntries(
              partnerNumbers.map((n) => [n.id, n.notification_only]),
          )
        : null;
    // eslint-disable-next-line react-hooks/purity -- rendered per request
    const now = Date.now();
    const onPhone = numbers.filter((n) => n.coexistence);

    return (
        <>
            <PageHeading
                title={t('channels.title')}
                description={t('channels.description')}
                actions={manage ? <ConnectAccountDialog /> : undefined}
            />
            <div className="space-y-6">
                <Card>
                    <CardHeader>
                        <CardTitle>{t('channels.accounts.title')}</CardTitle>
                        <CardDescription>
                            {t('channels.accounts.description')}
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        <AccountList
                            accounts={accounts}
                            numbers={numbers}
                            manage={manage}
                        />
                    </CardContent>
                </Card>
                <Card>
                    <CardHeader>
                        <CardTitle>{t('channels.numbers.title')}</CardTitle>
                        <CardDescription>
                            {t('channels.numbers.description')}
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        <PhoneNumberTable
                            numbers={numbers}
                            manage={manage}
                            modes={modes}
                            manageModes={manage && can(me, 'partner.manage')}
                        />
                    </CardContent>
                </Card>
                {queue.length > 0 && (
                    <Card data-testid="send-capacity">
                        <CardHeader>
                            <CardTitle>
                                {t('channels.capacity.title')}
                            </CardTitle>
                            <CardDescription>
                                {t('channels.capacity.description')}
                            </CardDescription>
                        </CardHeader>
                        <CardContent>
                            <SendCapacity queue={queue} numbers={numbers} />
                        </CardContent>
                    </Card>
                )}
                {onPhone.length > 0 && (
                    <Card data-testid="phone-app">
                        <CardHeader>
                            <CardTitle>
                                {t('channels.phoneApp.title')}
                            </CardTitle>
                            <CardDescription>
                                {t('channels.phoneApp.description')}
                            </CardDescription>
                        </CardHeader>
                        <CardContent>
                            <PhoneAppNumbers numbers={onPhone} now={now} />
                        </CardContent>
                    </Card>
                )}
                {manage && (
                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2">
                                <Webhook className="size-4" />
                                {t('channels.webhook.title')}
                            </CardTitle>
                            <CardDescription>
                                {t('channels.webhook.moved')}
                            </CardDescription>
                        </CardHeader>
                        <CardContent>
                            <Button asChild variant="outline">
                                <Link href="/settings/meta">
                                    {t('channels.webhook.open')} <ArrowRight />
                                </Link>
                            </Button>
                        </CardContent>
                    </Card>
                )}
            </div>
        </>
    );
}
