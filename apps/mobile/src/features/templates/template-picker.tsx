import {
    Building2,
    ChevronDown,
    Languages as LanguagesIcon,
    LayoutTemplate,
    Search,
    SearchX,
} from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import type { Schemas } from '@/api/client';
import { errorMessage } from '@/api/error-message';
import { useApi } from '@/api/use-api';
import { useTheme } from '@/design/theme';
import { useDebounced } from '@/features/contacts/parts';
import { useAuthHeaders } from '@/features/inbox/media';
import { definitionView } from '@/features/inbox/template-view';
import { templateKey } from '@/features/inbox/templates';
import { useT } from '@/i18n/i18n';
import {
    ChipBar,
    ErrorNotice,
    FilterChip,
    NativeSheet,
    Notice,
    SheetButton,
    SheetInfo,
    SheetSection,
    SheetText,
    StateView,
    TextField,
} from '@/ui/kit';

import { useTemplateList } from './api';
import { browseTemplates, exampleText, facet, recentOf } from './browse';
import { useLastUsed, useTemplateDates } from './dates';
import { STATUSES, statusTone } from './draft';
import { statusLines } from './insight';
import { SortChips, TagChips, tagsOf } from './filter-chips';
import {
    CATEGORIES,
    categoryIcon,
    categoryLabel,
    statusIcon,
    statusLabel,
} from './labels';
import { languageName } from './languages';
import { TemplatePreviewBubble } from './preview';
import { useRecentTemplates } from './recent';
import { searchWords } from './search';
import { sortTemplates, useTemplateSort } from './sort';
import { TemplateCard } from './template-card';

type Template = Schemas['Template'];

const PAGE = 20;

/**
 * Search, filters, the recently used templates and all the others as cards.
 * It scrolls with its parent: use it in a page or a sheet (`TemplatePicker`
 * is this in a sheet). `accountId` limits it to one WhatsApp account, since
 * a number can only send its own account's templates.
 */
export function TemplateBrowser({
    accountId,
    category: only,
    selected,
    onPick,
    edge = 0,
}: {
    accountId?: string;
    /** Only this category (an offer takes marketing templates). */
    category?: string;
    /** `templateKey` of the chosen one. */
    selected?: string;
    onPick: (t: Template) => void;
    /** The parent's side padding, so the chips run to the screen's edge. */
    edge?: number;
}) {
    const t = useT();
    const { spacing } = useTheme();
    const list = useTemplateList(accountId);
    const { recent } = useRecentTemplates();
    const [q, setQ] = useState('');
    const search = useDebounced(q, 200);
    const [status, setStatus] = useState('APPROVED');
    const [category, setCategory] = useState<string | undefined>();
    const [language, setLanguage] = useState<string | undefined>();
    const [tagId, setTag] = useState<string | undefined>();
    const [sort, setSort] = useTemplateSort();
    const lastUsed = useLastUsed(sort);
    const [shown, setShown] = useState(PAGE);

    const all = useMemo(
        () =>
            (list.data ?? []).filter(
                (x) => !only || x.category.toUpperCase() === only,
            ),
        [list.data, only],
    );
    const statuses = useMemo(() => {
        const has = new Set(all.map((x) => x.status.toUpperCase()));
        return STATUSES.filter((s) => s === 'APPROVED' || has.has(s));
    }, [all]);
    const categories = useMemo(() => {
        const has = new Set(all.map((x) => x.category.toUpperCase()));
        return CATEGORIES.filter((c) => has.has(c));
    }, [all]);
    const languages = useMemo(() => facet(all, (x) => x.language), [all]);
    const tags = useMemo(() => tagsOf(all), [all]);
    // A tag that is gone filters nothing.
    const tag = tags.some((x) => x.id === tagId) ? tagId : undefined;
    const items = useMemo(
        () =>
            sortTemplates(
                browseTemplates(all, {
                    q: search,
                    status,
                    category,
                    language,
                    tag,
                }),
                sort,
            ),
        [all, search, status, category, language, tag, sort],
    );
    const words = useMemo(() => searchWords(search), [search]);
    const filtered = Boolean(search.trim() || category || language || tag);
    // In the order of use they are first anyway, once the server knows it.
    const byUse = sort === 'used' && all.some((x) => x.last_used_at);
    const used =
        !byUse && status === 'APPROVED' && !filtered && all.length > 5
            ? recentOf(items, recent).slice(0, 3)
            : [];
    const rest = items.filter((x) => !used.includes(x));
    const accounts = facet(all, (x) => x.account_id).length > 1;

    const card = (x: Template, prefix = '') => (
        <TemplateCard
            key={`${prefix}${x.id}`}
            testID={`template-pick-${x.id}`}
            template={x}
            selected={templateKey(x) === selected}
            showAccount={accounts}
            hideApproved
            words={words}
            note={lastUsed(x)}
            onPress={onPick}
        />
    );

    if (list.isPending) return <StateView kind="loading" />;
    if (list.isError && !list.data)
        return (
            <ErrorNotice
                title={errorMessage(t, list.error)}
                onRetry={() => void list.refetch()}
            />
        );
    if (!all.length)
        return (
            <StateView
                kind="empty"
                icon={LayoutTemplate}
                title={t('templates.emptyTitle')}
                body={t('templates.picker.emptyBody')}
            />
        );
    return (
        <View testID="template-browser" style={{ gap: spacing.md }}>
            <TextField
                testID="template-search"
                label={t('common.search')}
                icon={Search}
                value={q}
                onChangeText={(v) => {
                    setQ(v);
                    setShown(PAGE);
                }}
                placeholder={t('templates.picker.searchPlaceholder')}
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="search"
            />
            <View style={{ marginHorizontal: -edge, marginVertical: -8 }}>
                <SortChips value={sort} onChange={setSort} />
                {categories.length > 1 || statuses.length > 1 ? (
                    <ChipBar label={t('templates.filters')}>
                        {statuses.length > 1
                            ? statuses.map((s) => (
                                  <FilterChip
                                      key={s}
                                      testID={`template-status-${s}`}
                                      icon={statusIcon(s)}
                                      label={statusLabel(t, s)}
                                      selected={status === s}
                                      onPress={() => setStatus(s)}
                                  />
                              ))
                            : null}
                        {categories.length > 1
                            ? categories.map((c) => (
                                  <FilterChip
                                      key={c}
                                      testID={`template-category-${c}`}
                                      icon={categoryIcon(c)}
                                      label={categoryLabel(t, c)}
                                      selected={category === c}
                                      onPress={() =>
                                          setCategory(
                                              category === c ? undefined : c,
                                          )
                                      }
                                  />
                              ))
                            : null}
                    </ChipBar>
                ) : null}
                {languages.length > 1 ? (
                    <ChipBar label={t('templates.detail.language')}>
                        {languages.map((l) => (
                            <FilterChip
                                key={l}
                                testID={`template-language-${l}`}
                                icon={LanguagesIcon}
                                label={languageName(l)}
                                selected={language === l}
                                onPress={() =>
                                    setLanguage(language === l ? undefined : l)
                                }
                            />
                        ))}
                    </ChipBar>
                ) : null}
                <TagChips tags={tags} value={tag} onChange={setTag} />
            </View>
            {used.length ? (
                <View testID="template-recent" style={{ gap: spacing.sm }}>
                    <SheetText kind="heading">
                        {t('templates.picker.recent')}
                    </SheetText>
                    {used.map((x) => card(x, 'recent-'))}
                </View>
            ) : null}
            {rest.length ? (
                <View style={{ gap: spacing.sm }}>
                    <SheetText kind="heading">
                        {used.length
                            ? t('templates.picker.all')
                            : t('templates.count', { count: rest.length })}
                    </SheetText>
                    {rest.slice(0, shown).map((x) => card(x))}
                    {rest.length > shown ? (
                        <SheetButton
                            plain
                            testID="template-more"
                            icon={ChevronDown}
                            label={t('templates.picker.more', {
                                count: rest.length - shown,
                            })}
                            onPress={() => setShown(shown + PAGE)}
                        />
                    ) : null}
                </View>
            ) : used.length ? null : (
                <StateView
                    kind="empty"
                    icon={SearchX}
                    title={t('templates.emptyFiltered')}
                />
            )}
        </View>
    );
}

/**
 * Why a template cannot be sent now, with what Meta says and recommends;
 * nothing for an approved one unless Meta will disable it.
 */
export function TemplateStatusNotice({ template }: { template: Template }) {
    const t = useT();
    const { when } = useTemplateDates();
    const status = template.status.toUpperCase();
    const lines = statusLines(t, template, when);
    if (!lines.length) return null;
    return (
        <Notice
            testID="template-not-approved"
            tone={statusTone(status) === 'danger' ? 'danger' : 'warning'}
            title={statusLabel(t, status)}
            body={lines.join('\n')}
        />
    );
}

/** The whole template as the customer sees it, with Meta's examples. */
export function TemplateFullPreview({
    template,
    testID = 'template-preview',
}: {
    template: Template;
    testID?: string;
}) {
    const t = useT();
    const { ws } = useApi();
    const headers = useAuthHeaders(ws);
    const view = useMemo(
        () => definitionView(template, exampleText(template)),
        [template],
    );
    return (
        <TemplatePreviewBubble
            testID={testID}
            view={view}
            ws={ws}
            headers={headers}
            label={t('templates.detail.preview')}
        />
    );
}

/**
 * The app's one way to choose a template outside a conversation: a tall
 * sheet with `TemplateBrowser`, and behind a card the whole template with
 * the button that takes it. Only approved templates can be taken unless
 * `anyStatus` is set.
 */
export function TemplatePicker({
    visible,
    onClose,
    onPick,
    title,
    accountId,
    category,
    selected,
    anyStatus,
}: {
    visible: boolean;
    onClose: () => void;
    onPick: (t: Template) => void;
    title?: string;
    accountId?: string;
    category?: string;
    selected?: string;
    anyStatus?: boolean;
}) {
    const t = useT();
    const { spacing } = useTheme();
    const { remember } = useRecentTemplates(visible);
    const [open, setOpen] = useState<Template | null>(null);
    const close = () => {
        setOpen(null);
        onClose();
    };
    const usable =
        open && (anyStatus || open.status.toUpperCase() === 'APPROVED');
    return (
        <NativeSheet
            visible={visible}
            onClose={close}
            onBack={open ? () => setOpen(null) : undefined}
            size="full"
            icon={LayoutTemplate}
            title={open ? open.name : (title ?? t('templates.picker.title'))}
            testID="template-picker"
            action={
                usable
                    ? {
                          testID: 'template-use',
                          label: t('templates.picker.use'),
                          onPress: () => {
                              remember(open);
                              onPick(open);
                              close();
                          },
                      }
                    : undefined
            }
        >
            {open ? (
                <>
                    <TemplateStatusNotice template={open} />
                    <TemplateFullPreview template={open} />
                    <TemplateFacts template={open} />
                </>
            ) : null}
            {visible ? (
                // Kept while a template is open: back finds the same search.
                <View style={{ display: open ? 'none' : 'flex' }}>
                    <TemplateBrowser
                        accountId={accountId}
                        category={category}
                        selected={selected}
                        onPick={setOpen}
                        edge={spacing.lg}
                    />
                </View>
            ) : null}
        </NativeSheet>
    );
}

/** Category, language and account of a template, as rows of a card. */
export function TemplateFacts({ template }: { template: Template }) {
    const t = useT();
    return (
        <SheetSection>
            <SheetInfo
                icon={categoryIcon(template.category)}
                label={t('templates.detail.category')}
                value={categoryLabel(t, template.category)}
            />
            <SheetInfo
                icon={LanguagesIcon}
                label={t('templates.detail.language')}
                value={`${languageName(template.language)} (${template.language})`}
            />
            {template.account_name ? (
                <SheetInfo
                    icon={Building2}
                    label={t('templates.detail.account')}
                    value={template.account_name}
                />
            ) : null}
        </SheetSection>
    );
}
