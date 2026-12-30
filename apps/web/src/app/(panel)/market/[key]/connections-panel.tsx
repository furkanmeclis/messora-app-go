'use client';

import { useCallback, useEffect, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
    CheckCircle2,
    ExternalLink,
    Pencil,
    Plug,
    RefreshCw,
    Store,
    Trash2,
    TriangleAlert,
} from 'lucide-react';
import { notify } from '@/components/notify';
import { useFormatDateTime } from '@/components/display-preferences';
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
    AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Spinner } from '@/components/ui/spinner';
import { useT } from '@/i18n/client';
import type { MessageKey } from '@/i18n/translate';
import { connectErrorKey, syncErrorKey } from '@/lib/extension-tools';
import type { Schemas } from '@/lib/types';
import {
    checkConnectionAction,
    createConnectionAction,
    deleteConnectionAction,
    getConnectionAction,
    renameConnectionAction,
} from '../actions';

type Connection = Schemas['ExtensionConnection'];
type Spec = Schemas['ExtensionConnectionSpec'];
type Method = Connection['method'];

const STATUS_VARIANT: Record<
    Connection['status'],
    'default' | 'secondary' | 'destructive' | 'outline'
> = {
    active: 'default',
    connecting: 'secondary',
    pending: 'outline',
    failing: 'destructive',
    removing: 'outline',
};

/** Is the connection waiting for something (the panel polls it)? */
const busy = (c: Connection) =>
    c.status === 'pending' || c.status === 'connecting';

/**
 * The connections (accounts, stores) of an installed integration: connect
 * one with the manifest's fields (authorize at the third party, or paste
 * the keys), see its status and webhooks, check, rename, remove.
 */
export function ConnectionsPanel({
    extensionKey,
    name,
    spec,
    initial,
    stores,
}: {
    extensionKey: string;
    name: string;
    spec: Spec;
    initial: Connection[];
    /** The online store of a connection, by the connection's ID. */
    stores: Record<string, string>;
}) {
    const t = useT();
    const formatDate = useFormatDateTime();
    const router = useRouter();
    const search = useSearchParams();
    const [list, setList] = useState(initial);
    const [open, setOpen] = useState(false);

    const replace = useCallback(
        (c: Connection) =>
            setList((l) =>
                l.some((x) => x.id === c.id)
                    ? l.map((x) => (x.id === c.id ? c : x))
                    : [c, ...l],
            ),
        [],
    );

    // Poll connections that are being connected (back from the third
    // party's approval page: ?connection=<id>).
    const waiting = list.filter(busy).map((c) => c.id);
    const returned = search.get('connection');
    useEffect(() => {
        const ids = new Set(waiting);
        if (returned) ids.add(returned);
        if (ids.size === 0) return;
        let n = 0;
        const timer = setInterval(async () => {
            n++;
            for (const id of ids) {
                const r = await getConnectionAction(extensionKey, id);
                if (r.ok) {
                    replace(r.data);
                    if (!busy(r.data)) ids.delete(id);
                }
            }
            if (ids.size === 0 || n >= 60) {
                clearInterval(timer);
                if (returned) router.replace(`/market/${extensionKey}`);
            }
        }, 3000);
        return () => clearInterval(timer);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [waiting.join(','), returned, extensionKey]);

    // Back from the third party without a connection: why.
    const refused = search.get('connect_error');

    const canAdd =
        spec.multiple ||
        list.filter((c) => c.status !== 'removing').length === 0;

    return (
        <Card data-testid="extension-connections">
            <CardHeader>
                <CardTitle className="flex items-center gap-2">
                    <Plug className="size-4 text-primary" />
                    {t('market.connections.title')}
                </CardTitle>
                <CardDescription>
                    {t(
                        spec.multiple
                            ? 'market.connections.hintMultiple'
                            : 'market.connections.hint',
                        { name },
                    )}
                </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
                {refused && (
                    <Alert variant="destructive" data-testid="connect-error">
                        <TriangleAlert />
                        <AlertDescription>
                            {t(connectErrorKey(refused) as MessageKey)}
                        </AlertDescription>
                    </Alert>
                )}
                {list.length === 0 && (
                    <p className="text-sm text-muted-foreground">
                        {t('market.connections.empty')}
                    </p>
                )}
                {list.map((c) => (
                    <ConnectionRow
                        key={c.id}
                        extensionKey={extensionKey}
                        connection={c}
                        store={stores[c.id]}
                        onChange={replace}
                        onRemoved={(id) =>
                            setList((l) => l.filter((x) => x.id !== id))
                        }
                        formatDate={formatDate}
                    />
                ))}
                {canAdd && (
                    <Button
                        className="w-full"
                        onClick={() => setOpen(true)}
                        data-testid="connection-add"
                    >
                        <Plug /> {t('market.connections.add')}
                    </Button>
                )}
                <ConnectDialog
                    open={open}
                    onOpenChange={setOpen}
                    extensionKey={extensionKey}
                    spec={spec}
                    onCreated={(c) => {
                        replace(c);
                        if (c.authorize_url) {
                            window.location.assign(c.authorize_url);
                            return;
                        }
                        setOpen(false);
                    }}
                />
            </CardContent>
        </Card>
    );
}

function ConnectionRow({
    extensionKey,
    connection: c,
    store,
    onChange,
    onRemoved,
    formatDate,
}: {
    extensionKey: string;
    connection: Connection;
    store?: string;
    onChange: (c: Connection) => void;
    onRemoved: (id: string) => void;
    formatDate: (iso: string | null | undefined) => string;
}) {
    const t = useT();
    const [pending, start] = useTransition();
    const [renaming, setRenaming] = useState(false);
    const [newName, setNewName] = useState(c.name);

    const check = () =>
        start(async () => {
            const r = await checkConnectionAction(extensionKey, c.id);
            if (notify(r) && r.ok) onChange(r.data);
        });
    const remove = () =>
        start(async () => {
            const r = await deleteConnectionAction(extensionKey, c.id);
            if (notify(r) && r.ok) onRemoved(c.id);
        });
    const rename = () =>
        start(async () => {
            const r = await renameConnectionAction(
                extensionKey,
                c.id,
                newName.trim(),
            );
            if (notify(r) && r.ok) {
                onChange(r.data);
                setRenaming(false);
            }
        });

    return (
        <div
            className="space-y-2 rounded-md border p-3 text-sm"
            data-testid="connection-row"
        >
            <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                    <p className="truncate font-medium">{c.name}</p>
                    {c.external_url && (
                        <p className="truncate text-xs text-muted-foreground">
                            {c.external_url}
                        </p>
                    )}
                </div>
                <Badge variant={STATUS_VARIANT[c.status]}>
                    {busy(c) && <Spinner className="size-3" />}
                    {t(`market.connections.status.${c.status}` as MessageKey)}
                </Badge>
            </div>
            {c.status === 'failing' && (
                <p className="flex items-start gap-1.5 text-xs text-destructive">
                    <TriangleAlert className="mt-0.5 size-3.5 shrink-0" />
                    <span>
                        {t(syncErrorKey(c.error_code) as MessageKey)}
                        {c.error_message && c.error_code !== 'revoked'
                            ? ` (${c.error_message})`
                            : ''}
                    </span>
                </p>
            )}
            <dl className="grid grid-cols-2 gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
                {c.last_ok_at && (
                    <>
                        <dt>{t('market.connections.lastOk')}</dt>
                        <dd>{formatDate(c.last_ok_at)}</dd>
                    </>
                )}
                {c.webhooks && (
                    <>
                        <dt>{t('market.connections.webhooks')}</dt>
                        <dd>
                            {t('market.connections.webhookCounts', {
                                processed: c.webhooks.processed,
                                failed: c.webhooks.failed,
                            })}
                        </dd>
                    </>
                )}
                {c.webhooks?.last_received_at && (
                    <>
                        <dt>{t('market.connections.lastWebhook')}</dt>
                        <dd>{formatDate(c.webhooks.last_received_at)}</dd>
                    </>
                )}
                {c.credentials
                    .filter((k) => k.hint)
                    .map((k) => (
                        <span key={k.field} className="contents">
                            <dt>{k.field}</dt>
                            <dd>…{k.hint}</dd>
                        </span>
                    ))}
            </dl>
            {c.status === 'pending' && c.authorize_url && (
                <Button asChild size="sm" variant="outline" className="w-full">
                    <a href={c.authorize_url}>
                        <ExternalLink /> {t('market.connections.authorize')}
                    </a>
                </Button>
            )}
            {renaming ? (
                <div className="flex gap-2">
                    <Input
                        value={newName}
                        maxLength={120}
                        onChange={(e) => setNewName(e.target.value)}
                        aria-label={t('market.connections.name')}
                    />
                    <Button
                        size="sm"
                        disabled={pending || !newName.trim()}
                        onClick={rename}
                    >
                        {t('market.connections.save')}
                    </Button>
                </div>
            ) : (
                c.status !== 'removing' && (
                    <div className="flex flex-wrap gap-1.5">
                        {store && (
                            <Button asChild size="sm" variant="outline">
                                <Link
                                    href={`/stores/${store}`}
                                    data-testid="connection-store"
                                >
                                    <Store /> {t('stores.page')}
                                </Link>
                            </Button>
                        )}
                        <Button
                            size="sm"
                            variant="outline"
                            disabled={pending || c.status === 'pending'}
                            onClick={check}
                        >
                            {pending ? <Spinner /> : <RefreshCw />}
                            {t('market.connections.check')}
                        </Button>
                        <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setRenaming(true)}
                        >
                            <Pencil /> {t('market.connections.rename')}
                        </Button>
                        <AlertDialog>
                            <AlertDialogTrigger asChild>
                                <Button
                                    size="sm"
                                    variant="ghost"
                                    disabled={pending}
                                    data-testid="connection-remove"
                                >
                                    <Trash2 /> {t('market.connections.remove')}
                                </Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent>
                                <AlertDialogHeader>
                                    <AlertDialogTitle>
                                        {t('market.connections.removeTitle', {
                                            name: c.name,
                                        })}
                                    </AlertDialogTitle>
                                    <AlertDialogDescription>
                                        {t('market.connections.removeBody')}
                                    </AlertDialogDescription>
                                </AlertDialogHeader>
                                <AlertDialogFooter>
                                    <AlertDialogCancel>
                                        {t('common.cancel')}
                                    </AlertDialogCancel>
                                    <AlertDialogAction onClick={remove}>
                                        {t('market.connections.remove')}
                                    </AlertDialogAction>
                                </AlertDialogFooter>
                            </AlertDialogContent>
                        </AlertDialog>
                    </div>
                )
            )}
        </div>
    );
}

function ConnectDialog({
    open,
    onOpenChange,
    extensionKey,
    spec,
    onCreated,
}: {
    open: boolean;
    onOpenChange: (v: boolean) => void;
    extensionKey: string;
    spec: Spec;
    onCreated: (c: Connection) => void;
}) {
    const t = useT();
    const [pending, start] = useTransition();
    const oauth = spec.auth === 'oauth2';
    const [method, setMethod] = useState<Method>(oauth ? 'oauth2' : 'api_key');
    const [name, setName] = useState('');
    const [values, setValues] = useState<Record<string, string>>(() =>
        Object.fromEntries(
            spec.fields.map((f) => [f.key, f.default ? String(f.default) : '']),
        ),
    );
    const [errors, setErrors] = useState<Record<string, string>>({});

    const fields =
        method === 'oauth2'
            ? spec.fields.filter((f) => spec.oauth_fields.includes(f.key))
            : spec.fields;

    const submit = () =>
        start(async () => {
            const body: Record<string, string> = {};
            for (const f of fields) {
                const v = values[f.key]?.trim() ?? '';
                if (v) body[f.key] = v;
            }
            const r = await createConnectionAction(extensionKey, {
                method,
                fields: body,
                ...(name.trim() ? { name: name.trim() } : {}),
            });
            if (!r.ok) {
                const fe: Record<string, string> = {};
                for (const [k, v] of Object.entries(r.fieldErrors ?? {})) {
                    fe[k.replace(/^fields\./, '')] = v;
                }
                setErrors(fe);
            }
            if (notify(r) && r.ok) {
                setErrors({});
                onCreated(r.data);
            }
        });

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>{t('market.connections.add')}</DialogTitle>
                    <DialogDescription>
                        {method === 'oauth2'
                            ? t('market.connections.oauthHint')
                            : t('market.connections.keysHint')}
                    </DialogDescription>
                </DialogHeader>
                <div className="space-y-3">
                    {fields.map((f) => (
                        <div key={f.key} className="space-y-1">
                            <Label htmlFor={`conn-${f.key}`}>
                                {f.label}
                                {f.optional && (
                                    <span className="ml-1 text-muted-foreground">
                                        ({t('market.connections.optional')})
                                    </span>
                                )}
                            </Label>
                            <Input
                                id={`conn-${f.key}`}
                                type={
                                    f.type === 'secret'
                                        ? 'password'
                                        : f.type === 'url'
                                          ? 'url'
                                          : 'text'
                                }
                                autoComplete="off"
                                placeholder={f.placeholder}
                                value={values[f.key] ?? ''}
                                onChange={(e) =>
                                    setValues((v) => ({
                                        ...v,
                                        [f.key]: e.target.value,
                                    }))
                                }
                                aria-invalid={!!errors[f.key]}
                            />
                            {errors[f.key] ? (
                                <p className="text-xs text-destructive">
                                    {errors[f.key]}
                                </p>
                            ) : (
                                f.help && (
                                    <p className="text-xs text-muted-foreground">
                                        {f.help}
                                    </p>
                                )
                            )}
                        </div>
                    ))}
                    <div className="space-y-1">
                        <Label htmlFor="conn-name">
                            {t('market.connections.name')}
                            <span className="ml-1 text-muted-foreground">
                                ({t('market.connections.optional')})
                            </span>
                        </Label>
                        <Input
                            id="conn-name"
                            value={name}
                            maxLength={120}
                            onChange={(e) => setName(e.target.value)}
                        />
                    </div>
                    {oauth && spec.manual && (
                        <button
                            type="button"
                            className="text-xs text-primary underline-offset-4 hover:underline"
                            onClick={() =>
                                setMethod(
                                    method === 'oauth2' ? 'api_key' : 'oauth2',
                                )
                            }
                            data-testid="connection-method-toggle"
                        >
                            {method === 'oauth2'
                                ? t('market.connections.useKeys')
                                : t('market.connections.useOAuth')}
                        </button>
                    )}
                </div>
                <DialogFooter>
                    <Button onClick={submit} disabled={pending}>
                        {pending ? (
                            <Spinner />
                        ) : method === 'oauth2' ? (
                            <ExternalLink />
                        ) : (
                            <CheckCircle2 />
                        )}
                        {method === 'oauth2'
                            ? t('market.connections.continue')
                            : t('market.connections.connect')}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
