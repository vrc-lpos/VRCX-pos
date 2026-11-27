import { CheckIcon, SparklesIcon, Trash2Icon } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import {
    commands,
    type ManualRelationOutput,
    type ManualRelationSuggestionOutput
} from '@/platform/tauri/bindings';
import { openUserDialog } from '@/services/dialogService';
import { toast } from '@/services/toastService';
import { useFriendRosterStore } from '@/state/friendRosterStore';
import { useRuntimeStore } from '@/state/runtimeStore';
import { useTrackedNonFriendsStore } from '@/state/trackedNonFriendsStore';
import { Badge } from '@/ui/shadcn/badge';
import { Button } from '@/ui/shadcn/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle
} from '@/ui/shadcn/dialog';
import { Input } from '@/ui/shadcn/input';
import { ScrollArea } from '@/ui/shadcn/scroll-area';
import { Spinner } from '@/ui/shadcn/spinner';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/ui/shadcn/tabs';

type PickerOption = {
    id: string;
    label: string;
};

function formatDate(iso: string): string {
    if (!iso) {
        return '';
    }
    return iso.slice(0, 10);
}

function buildSuggestionTooltip(
    suggestion: ManualRelationSuggestionOutput,
    t: (key: string, params?: Record<string, unknown>) => string
): string {
    if (suggestion.hardMatch) {
        return t('manual_relations.hard_match_tooltip');
    }
    return t('manual_relations.score_tooltip', {
        score: suggestion.score,
        weighted: (suggestion.weightedCount ?? 0).toFixed(1),
        density: (suggestion.densityBonus ?? 0).toFixed(1),
        multiplier: suggestion.multiplierPct,
        count: suggestion.count,
        days: suggestion.daysObservedSpan,
        startDate: suggestion.startDate,
        endDate: suggestion.endDate,
        absent: suggestion.countMeAbsent,
        unknown: suggestion.countUnknown,
        indepPct: suggestion.independentPct
    });
}

export function ManualRelationsDialog({
    open,
    onOpenChange,
    onChanged
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    onChanged: () => void;
}) {
    const { t } = useTranslation();
    const currentUserId =
        useRuntimeStore((state) => state.auth.currentUserId) ?? '';
    const friendsById = useFriendRosterStore((state) => state.friendsById);
    const trackedList = useTrackedNonFriendsStore((state) => state.trackedList);
    const loadTrackedNonFriends = useTrackedNonFriendsStore(
        (state) => state.loadTrackedNonFriends
    );

    const [relations, setRelations] = useState<ManualRelationOutput[]>([]);
    const [loadingList, setLoadingList] = useState(false);
    const [suggestions, setSuggestions] = useState<
        ManualRelationSuggestionOutput[]
    >([]);
    const [computingSuggestions, setComputingSuggestions] = useState(false);
    const [hasComputed, setHasComputed] = useState(false);

    const [userAId, setUserAId] = useState('');
    const [userBId, setUserBId] = useState('');
    const [searchA, setSearchA] = useState('');
    const [searchB, setSearchB] = useState('');

    const pickerOptions = useMemo<PickerOption[]>(() => {
        const seen = new Set<string>();
        const list: PickerOption[] = [];
        for (const [id, friend] of Object.entries(friendsById)) {
            if (!id || seen.has(id)) {
                continue;
            }
            seen.add(id);
            const label =
                (typeof friend?.displayName === 'string' &&
                    friend.displayName) ||
                id;
            list.push({ id, label });
        }
        for (const tracked of trackedList) {
            if (!tracked.userId || seen.has(tracked.userId)) {
                continue;
            }
            seen.add(tracked.userId);
            list.push({
                id: tracked.userId,
                label: tracked.displayName || tracked.userId
            });
        }
        list.sort((a, b) => a.label.localeCompare(b.label));
        return list;
    }, [friendsById, trackedList]);

    const nameById = useMemo(() => {
        const map = new Map<string, string>();
        for (const opt of pickerOptions) {
            map.set(opt.id, opt.label);
        }
        return map;
    }, [pickerOptions]);

    const filteredOptionsA = useMemo(() => {
        const q = searchA.trim().toLowerCase();
        if (!q) {
            return pickerOptions.slice(0, 80);
        }
        return pickerOptions
            .filter(
                (o) =>
                    o.label.toLowerCase().includes(q) ||
                    o.id.toLowerCase().includes(q)
            )
            .slice(0, 80);
    }, [pickerOptions, searchA]);

    const filteredOptionsB = useMemo(() => {
        const q = searchB.trim().toLowerCase();
        if (!q) {
            return pickerOptions.slice(0, 80);
        }
        return pickerOptions
            .filter(
                (o) =>
                    o.label.toLowerCase().includes(q) ||
                    o.id.toLowerCase().includes(q)
            )
            .slice(0, 80);
    }, [pickerOptions, searchB]);

    const loadRelations = useCallback(async () => {
        if (!currentUserId) {
            setRelations([]);
            return;
        }
        setLoadingList(true);
        try {
            const rows = await commands.appManualRelationsList(currentUserId);
            setRelations(rows);
        } catch (error) {
            console.error('Failed to load manual relations:', error);
        } finally {
            setLoadingList(false);
        }
    }, [currentUserId]);

    useEffect(() => {
        if (!open || !currentUserId) {
            return;
        }
        void loadTrackedNonFriends(currentUserId);
        void loadRelations();
    }, [open, currentUserId, loadTrackedNonFriends, loadRelations]);

    async function handleAdd(a: string, b: string) {
        if (!currentUserId || !a || !b || a === b) {
            return;
        }
        try {
            await commands.appManualRelationsUpsert({
                ownerUserId: currentUserId,
                userIdA: a,
                userIdB: b,
                relationType: 'friend'
            });
            setUserAId('');
            setUserBId('');
            await loadRelations();
            setSuggestions((prev) =>
                prev.map((s) =>
                    (s.userIdA === a && s.userIdB === b) ||
                    (s.userIdA === b && s.userIdB === a)
                        ? { ...s, isAdded: true }
                        : s
                )
            );
            onChanged();
        } catch (error) {
            toast.add({
                type: 'error',
                title:
                    error instanceof Error
                        ? error.message
                        : t('manual_relations.add_failed')
            });
        }
    }

    async function handleRemove(a: string, b: string) {
        if (!currentUserId) {
            return;
        }
        try {
            await commands.appManualRelationsRemove({
                ownerUserId: currentUserId,
                userIdA: a,
                userIdB: b
            });
            await loadRelations();
            setSuggestions((prev) =>
                prev.map((s) =>
                    (s.userIdA === a && s.userIdB === b) ||
                    (s.userIdA === b && s.userIdB === a)
                        ? { ...s, isAdded: false }
                        : s
                )
            );
            onChanged();
        } catch (error) {
            toast.add({
                type: 'error',
                title:
                    error instanceof Error
                        ? error.message
                        : t('manual_relations.remove_failed')
            });
        }
    }

    async function handleComputeSuggestions() {
        if (!currentUserId) {
            return;
        }
        setComputingSuggestions(true);
        try {
            const candidateIds = pickerOptions.map((o) => o.id);
            const rows = await commands.appManualRelationsComputeSuggestions(
                currentUserId,
                candidateIds
            );
            setSuggestions(rows);
            setHasComputed(true);
        } catch (error) {
            toast.add({
                type: 'error',
                title:
                    error instanceof Error
                        ? error.message
                        : t('manual_relations.compute_failed')
            });
        } finally {
            setComputingSuggestions(false);
        }
    }

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="flex max-h-[85vh] flex-col overflow-hidden sm:max-w-2xl">
                <DialogHeader>
                    <DialogTitle>{t('manual_relations.title')}</DialogTitle>
                    <DialogDescription>
                        {t('manual_relations.description')}
                    </DialogDescription>
                </DialogHeader>

                <Tabs
                    defaultValue="list"
                    className="flex min-h-0 flex-1 flex-col overflow-hidden"
                >
                    <TabsList className="grid w-full grid-cols-2">
                        <TabsTrigger value="list">
                            {t('manual_relations.tab_list')} ({relations.length}
                            )
                        </TabsTrigger>
                        <TabsTrigger value="suggest">
                            {t('manual_relations.tab_suggest')}
                        </TabsTrigger>
                    </TabsList>

                    <TabsContent
                        value="list"
                        className="mt-3 flex min-h-0 flex-1 flex-col gap-3 overflow-hidden"
                    >
                        <div className="bg-muted/30 flex flex-col gap-2.5 rounded-lg border p-3">
                            <div className="grid grid-cols-2 gap-3">
                                <div className="flex flex-col gap-1.5">
                                    <label className="text-xs font-medium">
                                        {t('manual_relations.user_a')}
                                    </label>
                                    <Input
                                        value={searchA}
                                        onChange={(e) =>
                                            setSearchA(e.target.value)
                                        }
                                        placeholder={t(
                                            'manual_relations.search_user'
                                        )}
                                        className="h-8 text-xs"
                                    />
                                    <select
                                        value={userAId}
                                        onChange={(e) =>
                                            setUserAId(e.target.value)
                                        }
                                        className="border-input bg-background h-8 rounded-md border px-2 text-xs"
                                    >
                                        <option value="">
                                            {t('manual_relations.select_user')}
                                        </option>
                                        {filteredOptionsA.map((opt) => (
                                            <option key={opt.id} value={opt.id}>
                                                {opt.label}
                                            </option>
                                        ))}
                                    </select>
                                </div>

                                <div className="flex flex-col gap-1.5">
                                    <label className="text-xs font-medium">
                                        {t('manual_relations.user_b')}
                                    </label>
                                    <Input
                                        value={searchB}
                                        onChange={(e) =>
                                            setSearchB(e.target.value)
                                        }
                                        placeholder={t(
                                            'manual_relations.search_user'
                                        )}
                                        className="h-8 text-xs"
                                    />
                                    <select
                                        value={userBId}
                                        onChange={(e) =>
                                            setUserBId(e.target.value)
                                        }
                                        className="border-input bg-background h-8 rounded-md border px-2 text-xs"
                                    >
                                        <option value="">
                                            {t('manual_relations.select_user')}
                                        </option>
                                        {filteredOptionsB.map((opt) => (
                                            <option key={opt.id} value={opt.id}>
                                                {opt.label}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            </div>

                            <div className="flex justify-end">
                                <Button
                                    type="button"
                                    size="sm"
                                    disabled={
                                        !userAId ||
                                        !userBId ||
                                        userAId === userBId
                                    }
                                    onClick={() =>
                                        void handleAdd(userAId, userBId)
                                    }
                                >
                                    {t('manual_relations.add_button')}
                                </Button>
                            </div>
                        </div>

                        <ScrollArea className="min-h-0 flex-1 pr-2">
                            {loadingList ? (
                                <div className="flex items-center justify-center py-10">
                                    <Spinner className="size-5" />
                                </div>
                            ) : relations.length === 0 ? (
                                <div className="text-muted-foreground py-10 text-center text-xs">
                                    {t('manual_relations.list_empty')}
                                </div>
                            ) : (
                                <div className="flex flex-col gap-2">
                                    {relations.map((rel) => (
                                        <div
                                            key={`${rel.userIdA}|${rel.userIdB}`}
                                            className="bg-card flex items-center justify-between rounded-md border px-3 py-2 text-xs"
                                        >
                                            <div className="flex min-w-0 items-center gap-2">
                                                <button
                                                    type="button"
                                                    className="hover:text-primary truncate font-medium underline underline-offset-2"
                                                    onClick={() =>
                                                        openUserDialog({
                                                            userId: rel.userIdA
                                                        })
                                                    }
                                                >
                                                    {nameById.get(
                                                        rel.userIdA
                                                    ) || rel.userIdA}
                                                </button>
                                                <span className="text-muted-foreground shrink-0">
                                                    ↔
                                                </span>
                                                <button
                                                    type="button"
                                                    className="hover:text-primary truncate font-medium underline underline-offset-2"
                                                    onClick={() =>
                                                        openUserDialog({
                                                            userId: rel.userIdB
                                                        })
                                                    }
                                                >
                                                    {nameById.get(
                                                        rel.userIdB
                                                    ) || rel.userIdB}
                                                </button>
                                            </div>
                                            <div className="flex shrink-0 items-center gap-3">
                                                <span className="text-muted-foreground text-[11px]">
                                                    {formatDate(rel.addedAt)}
                                                </span>
                                                <Button
                                                    type="button"
                                                    variant="ghost"
                                                    size="icon-sm"
                                                    className="text-destructive"
                                                    onClick={() =>
                                                        void handleRemove(
                                                            rel.userIdA,
                                                            rel.userIdB
                                                        )
                                                    }
                                                >
                                                    <Trash2Icon className="size-3.5" />
                                                </Button>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </ScrollArea>
                    </TabsContent>

                    <TabsContent
                        value="suggest"
                        className="mt-3 flex min-h-0 flex-1 flex-col gap-3 overflow-hidden"
                    >
                        <div className="flex flex-col gap-2">
                            <p className="text-muted-foreground text-xs">
                                {t('manual_relations.suggest_description')}
                            </p>
                            <div>
                                <Button
                                    type="button"
                                    size="sm"
                                    disabled={computingSuggestions}
                                    onClick={() =>
                                        void handleComputeSuggestions()
                                    }
                                >
                                    {computingSuggestions ? (
                                        <Spinner className="mr-1.5 size-3.5" />
                                    ) : (
                                        <SparklesIcon className="mr-1.5 size-3.5" />
                                    )}
                                    {t('manual_relations.suggest_button')}
                                </Button>
                            </div>
                        </div>

                        <ScrollArea className="min-h-0 flex-1 pr-2">
                            {suggestions.length > 0 ? (
                                <div className="flex flex-col gap-1.5">
                                    {suggestions.map((item) => (
                                        <div
                                            key={item.key}
                                            className="hover:bg-accent/40 flex items-center justify-between gap-2 rounded-md border px-3 py-2 text-xs"
                                        >
                                            <div className="flex min-w-0 flex-1 items-center gap-1.5">
                                                <button
                                                    type="button"
                                                    className="hover:text-primary max-w-40 truncate underline underline-offset-2"
                                                    onClick={() =>
                                                        openUserDialog({
                                                            userId: item.userIdA
                                                        })
                                                    }
                                                >
                                                    {nameById.get(
                                                        item.userIdA
                                                    ) || item.userIdA}
                                                </button>
                                                <span className="text-muted-foreground shrink-0">
                                                    ↔
                                                </span>
                                                <button
                                                    type="button"
                                                    className="hover:text-primary max-w-40 truncate underline underline-offset-2"
                                                    onClick={() =>
                                                        openUserDialog({
                                                            userId: item.userIdB
                                                        })
                                                    }
                                                >
                                                    {nameById.get(
                                                        item.userIdB
                                                    ) || item.userIdB}
                                                </button>
                                            </div>
                                            <Badge
                                                variant={
                                                    item.hardMatch
                                                        ? 'default'
                                                        : 'secondary'
                                                }
                                                className="cursor-help font-mono"
                                                title={buildSuggestionTooltip(
                                                    item,
                                                    t
                                                )}
                                            >
                                                {item.hardMatch
                                                    ? t(
                                                          'manual_relations.private_badge'
                                                      )
                                                    : item.score}
                                            </Badge>
                                            {item.isAdded ? (
                                                <span className="text-muted-foreground flex w-16 items-center justify-center gap-1 text-[11px]">
                                                    <CheckIcon className="size-3" />
                                                    {t(
                                                        'manual_relations.recorded'
                                                    )}
                                                </span>
                                            ) : (
                                                <Button
                                                    type="button"
                                                    size="sm"
                                                    variant="outline"
                                                    className="h-7 w-16 text-xs"
                                                    onClick={() =>
                                                        void handleAdd(
                                                            item.userIdA,
                                                            item.userIdB
                                                        )
                                                    }
                                                >
                                                    {t(
                                                        'manual_relations.add_button'
                                                    )}
                                                </Button>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            ) : hasComputed && !computingSuggestions ? (
                                <div className="text-muted-foreground py-10 text-center text-xs">
                                    {t('manual_relations.no_suggestions')}
                                </div>
                            ) : null}
                        </ScrollArea>
                    </TabsContent>
                </Tabs>
            </DialogContent>
        </Dialog>
    );
}
