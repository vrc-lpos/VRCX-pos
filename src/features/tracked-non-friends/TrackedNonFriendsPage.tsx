import {
    ActivityIcon,
    LayoutGridIcon,
    ListIcon,
    RefreshCwIcon,
    SearchIcon,
    Trash2Icon,
    UserIcon,
    UserPlusIcon,
    UsersIcon,
    XIcon
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { PageScaffold } from '@/components/layout/PageScaffold';
import { commands } from '@/platform/tauri/bindings';
import { openUserDialog } from '@/services/dialogService';
import { toast } from '@/services/toastService';
import { useRuntimeStore } from '@/state/runtimeStore';
import { useTrackedNonFriendsStore } from '@/state/trackedNonFriendsStore';
import { Badge } from '@/ui/shadcn/badge';
import { Button } from '@/ui/shadcn/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle
} from '@/ui/shadcn/dialog';
import { Input } from '@/ui/shadcn/input';
import { ScrollArea } from '@/ui/shadcn/scroll-area';
import { Spinner } from '@/ui/shadcn/spinner';
import { Switch } from '@/ui/shadcn/switch';

type VerifiedCandidate = {
    userId: string;
    displayName: string;
};

function formatDateTime(iso: string): string {
    if (!iso) {
        return '-';
    }
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) {
        return iso;
    }
    return date.toLocaleString();
}

export function TrackedNonFriendsPage() {
    const { t } = useTranslation();
    const currentUserId =
        useRuntimeStore((state) => state.auth.currentUserId) ?? '';
    const trackedList = useTrackedNonFriendsStore((state) => state.trackedList);
    const changeCounts = useTrackedNonFriendsStore(
        (state) => state.changeCounts
    );
    const feedRows = useTrackedNonFriendsStore((state) => state.feedRows);
    const autoRemoveOnFriendAdd = useTrackedNonFriendsStore(
        (state) => state.autoRemoveOnFriendAdd
    );
    const isLoading = useTrackedNonFriendsStore((state) => state.isLoading);
    const isLoadingFeed = useTrackedNonFriendsStore(
        (state) => state.isLoadingFeed
    );
    const isRefreshing = useTrackedNonFriendsStore(
        (state) => state.isRefreshing
    );
    const loadTrackedNonFriends = useTrackedNonFriendsStore(
        (state) => state.loadTrackedNonFriends
    );
    const loadFeed = useTrackedNonFriendsStore((state) => state.loadFeed);
    const addTrackedNonFriend = useTrackedNonFriendsStore(
        (state) => state.addTrackedNonFriend
    );
    const removeTrackedNonFriend = useTrackedNonFriendsStore(
        (state) => state.removeTrackedNonFriend
    );
    const setAutoRemoveOnFriendAdd = useTrackedNonFriendsStore(
        (state) => state.setAutoRemoveOnFriendAdd
    );
    const refreshTrackedNonFriends = useTrackedNonFriendsStore(
        (state) => state.refreshTrackedNonFriends
    );

    const [searchQuery, setSearchQuery] = useState('');
    const [viewMode, setViewMode] = useState<'grid' | 'table'>('grid');
    const [visibleLimit, setVisibleLimit] = useState(120);
    const [filterUserId, setFilterUserId] = useState<string | null>(null);
    const [feedKinds, setFeedKinds] = useState<Set<'Status' | 'Bio'>>(
        () => new Set(['Status', 'Bio'])
    );

    const [addDialogOpen, setAddDialogOpen] = useState(false);
    const [addInput, setAddInput] = useState('');
    const [addError, setAddError] = useState('');
    const [isVerifying, setIsVerifying] = useState(false);
    const [verifiedUser, setVerifiedUser] = useState<VerifiedCandidate | null>(
        null
    );

    const [deleteTarget, setDeleteTarget] = useState<{
        userId: string;
        displayName: string;
    } | null>(null);

    useEffect(() => {
        if (!currentUserId) {
            return;
        }
        void loadTrackedNonFriends(currentUserId).then(() =>
            loadFeed(currentUserId)
        );
    }, [currentUserId, loadTrackedNonFriends, loadFeed]);

    const filteredUsers = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        if (!q) {
            return trackedList;
        }
        return trackedList.filter(
            (item) =>
                item.userId.toLowerCase().includes(q) ||
                item.displayName.toLowerCase().includes(q)
        );
    }, [trackedList, searchQuery]);

    const visibleUsers = useMemo(
        () => filteredUsers.slice(0, visibleLimit),
        [filteredUsers, visibleLimit]
    );

    const filteredFeed = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        return feedRows.filter((row) => {
            if (row.kind === 'Status' && !feedKinds.has('Status')) {
                return false;
            }
            if (row.kind === 'Bio' && !feedKinds.has('Bio')) {
                return false;
            }
            if (filterUserId && row.userId !== filterUserId) {
                return false;
            }
            if (!q) {
                return true;
            }
            return (
                row.displayName.toLowerCase().includes(q) ||
                row.userId.toLowerCase().includes(q) ||
                row.bio.toLowerCase().includes(q) ||
                row.statusDescription.toLowerCase().includes(q)
            );
        });
    }, [feedRows, feedKinds, filterUserId, searchQuery]);

    function toggleFeedKind(kind: 'Status' | 'Bio') {
        setFeedKinds((prev) => {
            const next = new Set(prev);
            if (next.has(kind)) {
                next.delete(kind);
            } else {
                next.add(kind);
            }
            return next;
        });
    }

    async function handleManualRefresh() {
        const refreshed = await refreshTrackedNonFriends({ force: true });
        if (refreshed) {
            toast.add({
                type: 'success',
                title: t('tracked_nonfriends.refresh_done')
            });
        }
    }

    async function handleVerifyUser() {
        const targetId = addInput.trim();
        if (!targetId) {
            return;
        }
        setAddError('');
        setIsVerifying(true);
        try {
            const response = await commands.appVrchatUserGet({
                userId: targetId,
                force: true
            });
            const json = JSON.parse(response.data || '{}') as Record<
                string,
                unknown
            > | null;
            const resolvedId =
                (typeof json?.id === 'string' && json.id) || targetId;
            const resolvedName =
                (typeof json?.displayName === 'string' && json.displayName) ||
                resolvedId;
            setVerifiedUser({
                userId: resolvedId,
                displayName: resolvedName
            });
        } catch (error) {
            setAddError(
                error instanceof Error
                    ? error.message
                    : t('tracked_nonfriends.verify_failed')
            );
        } finally {
            setIsVerifying(false);
        }
    }

    async function handleConfirmAdd() {
        if (!verifiedUser) {
            return;
        }
        await addTrackedNonFriend(
            verifiedUser.userId,
            verifiedUser.displayName
        );
        toast.add({
            type: 'success',
            title: t('tracked_nonfriends.added_toast', {
                name: verifiedUser.displayName
            })
        });
        setAddDialogOpen(false);
        setAddInput('');
        setAddError('');
        setVerifiedUser(null);
    }

    async function handleConfirmDelete() {
        if (!deleteTarget) {
            return;
        }
        await removeTrackedNonFriend(deleteTarget.userId);
        if (filterUserId === deleteTarget.userId) {
            setFilterUserId(null);
        }
        setDeleteTarget(null);
    }

    return (
        <PageScaffold className="flex flex-col gap-3 overflow-hidden p-4">
            <div className="bg-card flex shrink-0 flex-col gap-3 rounded-xl border p-4 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                        <h1 className="text-lg font-semibold tracking-tight">
                            {t('tracked_nonfriends.title')}
                        </h1>
                        <Badge variant="secondary" className="gap-1">
                            <UsersIcon className="size-3.5" />
                            {trackedList.length}
                        </Badge>
                        <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            disabled={isRefreshing}
                            onClick={() => void handleManualRefresh()}
                            aria-label={t('common.actions.refresh')}
                        >
                            <RefreshCwIcon
                                className={
                                    isRefreshing
                                        ? 'size-4 animate-spin'
                                        : 'size-4'
                                }
                            />
                        </Button>
                    </div>

                    <div className="relative max-w-sm min-w-48 flex-1">
                        <SearchIcon className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2" />
                        <Input
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder={t(
                                'tracked_nonfriends.search_placeholder'
                            )}
                            className="h-8 pr-7 pl-8 text-xs"
                        />
                        {searchQuery ? (
                            <button
                                type="button"
                                className="text-muted-foreground hover:text-foreground absolute top-1/2 right-2 -translate-y-1/2"
                                onClick={() => setSearchQuery('')}
                            >
                                <XIcon className="size-3.5" />
                            </button>
                        ) : null}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <label className="bg-muted/30 flex items-center gap-2 rounded-lg border px-2.5 py-1 text-xs">
                            <span className="text-muted-foreground">
                                {t(
                                    'tracked_nonfriends.auto_remove_on_friend_add'
                                )}
                            </span>
                            <Switch
                                checked={autoRemoveOnFriendAdd}
                                onCheckedChange={(checked) =>
                                    void setAutoRemoveOnFriendAdd(checked)
                                }
                            />
                        </label>
                        <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() =>
                                setViewMode((m) =>
                                    m === 'grid' ? 'table' : 'grid'
                                )
                            }
                        >
                            {viewMode === 'grid' ? (
                                <ListIcon className="mr-1.5 size-3.5" />
                            ) : (
                                <LayoutGridIcon className="mr-1.5 size-3.5" />
                            )}
                            {viewMode === 'grid'
                                ? t('tracked_nonfriends.table_view')
                                : t('tracked_nonfriends.grid_view')}
                        </Button>
                        <Button
                            type="button"
                            size="sm"
                            onClick={() => {
                                setAddInput('');
                                setAddError('');
                                setVerifiedUser(null);
                                setAddDialogOpen(true);
                            }}
                        >
                            <UserPlusIcon className="mr-1.5 size-3.5" />
                            {t('tracked_nonfriends.add_button')}
                        </Button>
                    </div>
                </div>

                {viewMode === 'grid' && visibleUsers.length > 0 ? (
                    <div className="flex flex-col gap-2">
                        <div className="grid max-h-40 grid-cols-2 gap-2 overflow-y-auto pr-1 sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-7">
                            {visibleUsers.map((entry) => {
                                const active = filterUserId === entry.userId;
                                const counts = changeCounts[entry.userId];
                                return (
                                    <div
                                        key={entry.userId}
                                        className={`group relative flex flex-col items-center gap-1 rounded-lg border p-2 text-center transition-colors ${
                                            active
                                                ? 'border-primary/40 bg-primary/10'
                                                : 'hover:border-border hover:bg-muted/40 border-transparent'
                                        }`}
                                    >
                                        <button
                                            type="button"
                                            className="bg-muted flex size-9 items-center justify-center rounded-full"
                                            onClick={() =>
                                                setFilterUserId(
                                                    active ? null : entry.userId
                                                )
                                            }
                                            title={t(
                                                'tracked_nonfriends.filter_by_user'
                                            )}
                                        >
                                            <UserIcon className="text-muted-foreground size-4" />
                                        </button>
                                        <button
                                            type="button"
                                            className="w-full truncate text-xs font-medium hover:underline"
                                            onClick={() =>
                                                openUserDialog({
                                                    userId: entry.userId
                                                })
                                            }
                                        >
                                            {entry.displayName || entry.userId}
                                        </button>
                                        {counts &&
                                        (counts.nameChanges > 0 ||
                                            counts.bioChanges > 0) ? (
                                            <span className="text-muted-foreground text-[10px]">
                                                {t(
                                                    'tracked_nonfriends.change_summary',
                                                    {
                                                        names: counts.nameChanges,
                                                        bios: counts.bioChanges
                                                    }
                                                )}
                                            </span>
                                        ) : null}
                                        <button
                                            type="button"
                                            className="bg-destructive text-destructive-foreground absolute -top-1 -right-1 flex size-5 items-center justify-center rounded-full opacity-0 shadow-sm transition-opacity group-hover:opacity-100"
                                            onClick={() =>
                                                setDeleteTarget({
                                                    userId: entry.userId,
                                                    displayName:
                                                        entry.displayName ||
                                                        entry.userId
                                                })
                                            }
                                            aria-label={t(
                                                'common.actions.delete'
                                            )}
                                        >
                                            <XIcon className="size-3" />
                                        </button>
                                    </div>
                                );
                            })}
                        </div>
                        {filteredUsers.length > visibleUsers.length ? (
                            <div className="flex justify-center">
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="ghost"
                                    className="h-7 text-xs"
                                    onClick={() =>
                                        setVisibleLimit((n) => n + 120)
                                    }
                                >
                                    {t('tracked_nonfriends.load_more', {
                                        shown: visibleUsers.length,
                                        total: filteredUsers.length
                                    })}
                                </Button>
                            </div>
                        ) : null}
                    </div>
                ) : null}
            </div>

            {viewMode === 'table' ? (
                <div className="bg-card flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border shadow-sm">
                    <ScrollArea className="min-h-0 flex-1">
                        {isLoading ? (
                            <div className="flex items-center justify-center py-16">
                                <Spinner className="size-6" />
                            </div>
                        ) : filteredUsers.length === 0 ? (
                            <div className="text-muted-foreground py-16 text-center text-sm">
                                {t('tracked_nonfriends.empty')}
                            </div>
                        ) : (
                            <table className="w-full text-left text-xs">
                                <thead className="bg-muted/40 text-muted-foreground sticky top-0 border-b">
                                    <tr>
                                        <th className="px-4 py-2.5 font-medium">
                                            {t('tracked_nonfriends.col_user')}
                                        </th>
                                        <th className="px-4 py-2.5 font-medium">
                                            {t(
                                                'tracked_nonfriends.col_added_at'
                                            )}
                                        </th>
                                        <th className="px-4 py-2.5 font-medium">
                                            {t(
                                                'tracked_nonfriends.col_changes'
                                            )}
                                        </th>
                                        <th className="px-4 py-2.5 text-right font-medium">
                                            {t('common.actions.actions')}
                                        </th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y">
                                    {visibleUsers.map((entry) => {
                                        const counts =
                                            changeCounts[entry.userId];
                                        return (
                                            <tr
                                                key={entry.userId}
                                                className="hover:bg-muted/30"
                                            >
                                                <td className="px-4 py-2.5">
                                                    <button
                                                        type="button"
                                                        className="font-medium hover:underline"
                                                        onClick={() =>
                                                            openUserDialog({
                                                                userId: entry.userId
                                                            })
                                                        }
                                                    >
                                                        {entry.displayName ||
                                                            entry.userId}
                                                    </button>
                                                    <div className="text-muted-foreground text-[11px]">
                                                        {entry.userId}
                                                    </div>
                                                </td>
                                                <td className="text-muted-foreground px-4 py-2.5">
                                                    {formatDateTime(
                                                        entry.addedAt
                                                    )}
                                                </td>
                                                <td className="px-4 py-2.5">
                                                    {t(
                                                        'tracked_nonfriends.change_summary',
                                                        {
                                                            names:
                                                                counts?.nameChanges ??
                                                                0,
                                                            bios:
                                                                counts?.bioChanges ??
                                                                0
                                                        }
                                                    )}
                                                </td>
                                                <td className="px-4 py-2.5 text-right">
                                                    <Button
                                                        type="button"
                                                        variant="ghost"
                                                        size="icon-sm"
                                                        className="text-destructive"
                                                        onClick={() =>
                                                            setDeleteTarget({
                                                                userId: entry.userId,
                                                                displayName:
                                                                    entry.displayName ||
                                                                    entry.userId
                                                            })
                                                        }
                                                    >
                                                        <Trash2Icon className="size-4" />
                                                    </Button>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        )}
                    </ScrollArea>
                </div>
            ) : (
                <div className="bg-card flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border shadow-sm">
                    <div className="bg-muted/20 flex items-center justify-between border-b px-4 py-2.5">
                        <div className="text-muted-foreground flex items-center gap-2 text-sm font-medium">
                            <ActivityIcon className="size-4" />
                            <span>{t('tracked_nonfriends.feed_title')}</span>
                            {filterUserId ? (
                                <Badge variant="secondary" className="gap-1">
                                    <span>
                                        {trackedList.find(
                                            (u) => u.userId === filterUserId
                                        )?.displayName || filterUserId}
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() => setFilterUserId(null)}
                                    >
                                        <XIcon className="size-3" />
                                    </button>
                                </Badge>
                            ) : null}
                        </div>
                        <div className="flex items-center gap-1.5">
                            <Button
                                type="button"
                                size="sm"
                                variant={
                                    feedKinds.has('Status')
                                        ? 'secondary'
                                        : 'outline'
                                }
                                className="h-7 px-2.5 text-xs"
                                onClick={() => toggleFeedKind('Status')}
                            >
                                {t('tracked_nonfriends.filter_status')}
                            </Button>
                            <Button
                                type="button"
                                size="sm"
                                variant={
                                    feedKinds.has('Bio')
                                        ? 'secondary'
                                        : 'outline'
                                }
                                className="h-7 px-2.5 text-xs"
                                onClick={() => toggleFeedKind('Bio')}
                            >
                                {t('tracked_nonfriends.filter_bio')}
                            </Button>
                            <Button
                                type="button"
                                variant="ghost"
                                size="icon-sm"
                                disabled={isLoadingFeed}
                                onClick={() => void loadFeed()}
                            >
                                <RefreshCwIcon
                                    className={
                                        isLoadingFeed
                                            ? 'size-3.5 animate-spin'
                                            : 'size-3.5'
                                    }
                                />
                            </Button>
                        </div>
                    </div>

                    <ScrollArea className="min-h-0 flex-1">
                        {isLoadingFeed ? (
                            <div className="flex items-center justify-center py-16">
                                <Spinner className="size-6" />
                            </div>
                        ) : filteredFeed.length === 0 ? (
                            <div className="text-muted-foreground flex flex-col items-center justify-center py-16 text-sm">
                                <ActivityIcon className="mb-2 size-8 opacity-20" />
                                {t('tracked_nonfriends.feed_empty')}
                            </div>
                        ) : (
                            <div className="divide-y">
                                {filteredFeed.map((row) => (
                                    <div
                                        key={`${row.kind}-${row.id}-${row.createdAt}`}
                                        className="flex items-start gap-3 px-4 py-2.5 text-xs"
                                    >
                                        <span className="text-muted-foreground w-36 shrink-0 tabular-nums">
                                            {formatDateTime(row.createdAt)}
                                        </span>
                                        <Badge
                                            variant="outline"
                                            className="w-16 shrink-0 justify-center text-[10px]"
                                        >
                                            {row.kind}
                                        </Badge>
                                        <button
                                            type="button"
                                            className="w-36 shrink-0 truncate text-left font-medium hover:underline"
                                            onClick={() =>
                                                openUserDialog({
                                                    userId: row.userId
                                                })
                                            }
                                        >
                                            {row.displayName || row.userId}
                                        </button>
                                        <div className="min-w-0 flex-1 break-words">
                                            {row.kind === 'Status' ? (
                                                <span>
                                                    <span className="font-medium">
                                                        {row.status}
                                                    </span>
                                                    {row.statusDescription
                                                        ? ` — ${row.statusDescription}`
                                                        : ''}
                                                </span>
                                            ) : (
                                                <div className="whitespace-pre-wrap">
                                                    {row.bio || '-'}
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </ScrollArea>
                </div>
            )}

            <Dialog open={addDialogOpen} onOpenChange={setAddDialogOpen}>
                <DialogContent className="sm:max-w-sm">
                    <DialogHeader>
                        <DialogTitle>
                            {t('tracked_nonfriends.add_dialog_title')}
                        </DialogTitle>
                        <DialogDescription>
                            {t('tracked_nonfriends.add_dialog_hint')}
                        </DialogDescription>
                    </DialogHeader>
                    {!verifiedUser ? (
                        <div className="flex flex-col gap-2 py-2">
                            <Input
                                value={addInput}
                                onChange={(e) => setAddInput(e.target.value)}
                                placeholder="usr_xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
                                disabled={isVerifying}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                        void handleVerifyUser();
                                    }
                                }}
                            />
                            {addError ? (
                                <p className="text-destructive text-xs">
                                    {addError}
                                </p>
                            ) : null}
                            <DialogFooter className="mt-2">
                                <Button
                                    type="button"
                                    variant="outline"
                                    onClick={() => setAddDialogOpen(false)}
                                >
                                    {t('common.actions.cancel')}
                                </Button>
                                <Button
                                    type="button"
                                    disabled={!addInput.trim() || isVerifying}
                                    onClick={() => void handleVerifyUser()}
                                >
                                    {isVerifying ? (
                                        <Spinner className="mr-1.5 size-3.5" />
                                    ) : null}
                                    {t('common.actions.confirm')}
                                </Button>
                            </DialogFooter>
                        </div>
                    ) : (
                        <div className="flex flex-col gap-3 py-2">
                            <div className="rounded-lg border p-3">
                                <p className="text-sm font-medium">
                                    {verifiedUser.displayName}
                                </p>
                                <p className="text-muted-foreground text-xs">
                                    {verifiedUser.userId}
                                </p>
                            </div>
                            <DialogFooter>
                                <Button
                                    type="button"
                                    variant="outline"
                                    onClick={() => setVerifiedUser(null)}
                                >
                                    {t('common.actions.back')}
                                </Button>
                                <Button
                                    type="button"
                                    onClick={() => void handleConfirmAdd()}
                                >
                                    {t('common.actions.confirm')}
                                </Button>
                            </DialogFooter>
                        </div>
                    )}
                </DialogContent>
            </Dialog>

            <Dialog
                open={Boolean(deleteTarget)}
                onOpenChange={(open) => {
                    if (!open) {
                        setDeleteTarget(null);
                    }
                }}
            >
                <DialogContent className="sm:max-w-sm">
                    <DialogHeader>
                        <DialogTitle>{t('common.actions.confirm')}</DialogTitle>
                        <DialogDescription>
                            {t('tracked_nonfriends.remove_confirm', {
                                name: deleteTarget?.displayName ?? ''
                            })}
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => setDeleteTarget(null)}
                        >
                            {t('common.actions.cancel')}
                        </Button>
                        <Button
                            type="button"
                            variant="destructive"
                            onClick={() => void handleConfirmDelete()}
                        >
                            {t('common.actions.confirm')}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </PageScaffold>
    );
}
