import {
    MapPinIcon,
    RefreshCcwIcon,
    TrendingDownIcon,
    TrendingUpIcon,
    UsersIcon
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { PageScaffold } from '@/components/layout/PageScaffold';
import {
    commands,
    type HotWorldFriendOutput,
    type HotWorldOutput
} from '@/platform/tauri/bindings';
import { openUserDialog, openWorldDialog } from '@/services/dialogService';
import { useRuntimeStore } from '@/state/runtimeStore';
import { Badge } from '@/ui/shadcn/badge';
import { Button } from '@/ui/shadcn/button';
import { ScrollArea } from '@/ui/shadcn/scroll-area';
import {
    Sheet,
    SheetContent,
    SheetHeader,
    SheetTitle
} from '@/ui/shadcn/sheet';
import { Spinner } from '@/ui/shadcn/spinner';

const DAY_OPTIONS = [7, 30, 90] as const;

export function HotWorldsPage() {
    const { t } = useTranslation();
    const currentUserId =
        useRuntimeStore((state) => state.auth.currentUserId) ?? '';

    const [selectedDays, setSelectedDays] = useState<number>(30);
    const [worlds, setWorlds] = useState<HotWorldOutput[]>([]);
    const [isLoading, setIsLoading] = useState(false);

    const [selectedWorld, setSelectedWorld] = useState<HotWorldOutput | null>(
        null
    );
    const [friendDetail, setFriendDetail] = useState<HotWorldFriendOutput[]>(
        []
    );
    const [isLoadingDetail, setIsLoadingDetail] = useState(false);

    const loadWorlds = useCallback(
        async (days: number) => {
            if (!currentUserId) {
                setWorlds([]);
                return;
            }
            setIsLoading(true);
            try {
                const rows = await commands.appHotWorldsList(
                    currentUserId,
                    days,
                    30
                );
                setWorlds(rows);
            } catch (error) {
                console.error('Failed to load hot worlds:', error);
                setWorlds([]);
            } finally {
                setIsLoading(false);
            }
        },
        [currentUserId]
    );

    useEffect(() => {
        void loadWorlds(selectedDays);
    }, [loadWorlds, selectedDays]);

    async function handleOpenWorldDetail(world: HotWorldOutput) {
        setSelectedWorld(world);
        if (!currentUserId) {
            setFriendDetail([]);
            return;
        }
        setIsLoadingDetail(true);
        try {
            const rows = await commands.appHotWorldFriendsList(
                currentUserId,
                world.worldId,
                selectedDays
            );
            setFriendDetail(rows);
        } catch (error) {
            console.error('Failed to load hot world friends:', error);
            setFriendDetail([]);
        } finally {
            setIsLoadingDetail(false);
        }
    }

    const displayed = useMemo(() => worlds.slice(0, 20), [worlds]);
    const maxFriends = displayed[0]?.uniqueFriends || 1;
    const totalVisits = useMemo(
        () => worlds.reduce((sum, w) => sum + w.visitCount, 0),
        [worlds]
    );
    const risingCount = useMemo(
        () => worlds.filter((w) => w.trend === 'rising').length,
        [worlds]
    );
    const coolingCount = useMemo(
        () => worlds.filter((w) => w.trend === 'cooling').length,
        [worlds]
    );

    const columns = useMemo(() => {
        const ranked = displayed.map((w, idx) => ({ ...w, rank: idx + 1 }));
        const mid = Math.ceil(ranked.length / 2);
        return [ranked.slice(0, mid), ranked.slice(mid)];
    }, [displayed]);

    return (
        <PageScaffold className="flex flex-col gap-3 overflow-hidden p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h1 className="text-lg font-semibold tracking-tight">
                        {t('hot_worlds.title')}
                    </h1>
                    <p className="text-muted-foreground text-xs">
                        {t('hot_worlds.description')}
                    </p>
                </div>

                <div className="flex items-center gap-1.5">
                    {DAY_OPTIONS.map((days) => (
                        <Button
                            key={days}
                            type="button"
                            size="sm"
                            variant={
                                selectedDays === days ? 'default' : 'outline'
                            }
                            onClick={() => setSelectedDays(days)}
                        >
                            {t('hot_worlds.days_option', { days })}
                        </Button>
                    ))}
                    <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        disabled={isLoading}
                        onClick={() => void loadWorlds(selectedDays)}
                    >
                        <RefreshCcwIcon
                            className={
                                isLoading ? 'size-4 animate-spin' : 'size-4'
                            }
                        />
                    </Button>
                </div>
            </div>

            {isLoading ? (
                <div className="flex flex-1 items-center justify-center">
                    <Spinner className="size-6" />
                </div>
            ) : worlds.length === 0 ? (
                <div className="text-muted-foreground flex flex-1 items-center justify-center text-sm">
                    {t('hot_worlds.empty')}
                </div>
            ) : (
                <ScrollArea className="min-h-0 flex-1">
                    <div className="mx-auto flex max-w-5xl flex-col gap-4 pb-6">
                        <div className="flex flex-wrap items-center gap-3">
                            <div className="bg-card flex items-center gap-2 rounded-lg border px-3 py-2">
                                <MapPinIcon className="text-muted-foreground size-3.5" />
                                <span className="text-sm font-medium tabular-nums">
                                    {totalVisits.toLocaleString()}
                                </span>
                                <span className="text-muted-foreground text-xs">
                                    {t('hot_worlds.total_visits')}
                                </span>
                            </div>
                            {risingCount > 0 ? (
                                <div className="bg-card flex items-center gap-2 rounded-lg border px-3 py-2">
                                    <TrendingUpIcon className="size-3.5 text-green-500" />
                                    <span className="text-sm font-medium tabular-nums">
                                        {risingCount}
                                    </span>
                                    <span className="text-muted-foreground text-xs">
                                        {t('hot_worlds.rising')}
                                    </span>
                                </div>
                            ) : null}
                            {coolingCount > 0 ? (
                                <div className="bg-card flex items-center gap-2 rounded-lg border px-3 py-2">
                                    <TrendingDownIcon className="size-3.5 text-blue-400" />
                                    <span className="text-sm font-medium tabular-nums">
                                        {coolingCount}
                                    </span>
                                    <span className="text-muted-foreground text-xs">
                                        {t('hot_worlds.cooling')}
                                    </span>
                                </div>
                            ) : null}
                        </div>

                        <div className="grid grid-cols-1 gap-x-6 gap-y-1 md:grid-cols-2">
                            {columns.map((col, colIdx) => (
                                <div key={colIdx} className="flex flex-col">
                                    {col.map((world) => {
                                        const pct = Math.max(
                                            6,
                                            Math.round(
                                                (world.uniqueFriends /
                                                    maxFriends) *
                                                    100
                                            )
                                        );
                                        return (
                                            <button
                                                key={world.worldId}
                                                type="button"
                                                onClick={() =>
                                                    void handleOpenWorldDetail(
                                                        world
                                                    )
                                                }
                                                className={`hover:bg-accent flex w-full items-start gap-3 rounded-lg px-3 py-2.5 text-left transition-colors ${
                                                    world.rank === 1
                                                        ? 'bg-primary/5'
                                                        : ''
                                                }`}
                                            >
                                                <span
                                                    className={`mt-0.5 w-7 shrink-0 text-right font-mono text-sm font-bold ${
                                                        world.rank === 1
                                                            ? 'text-primary'
                                                            : 'text-muted-foreground'
                                                    }`}
                                                >
                                                    #{world.rank}
                                                </span>
                                                <div className="min-w-0 flex-1">
                                                    <div className="flex items-center gap-1.5">
                                                        <span className="truncate text-sm font-medium">
                                                            {world.worldName}
                                                        </span>
                                                        {world.trend ===
                                                        'rising' ? (
                                                            <TrendingUpIcon className="size-3.5 shrink-0 text-green-500" />
                                                        ) : world.trend ===
                                                          'cooling' ? (
                                                            <TrendingDownIcon className="size-3.5 shrink-0 text-blue-400" />
                                                        ) : null}
                                                    </div>
                                                    <div className="text-muted-foreground mt-0.5 text-xs">
                                                        {t(
                                                            'hot_worlds.stats_line',
                                                            {
                                                                friends:
                                                                    world.uniqueFriends,
                                                                visits: world.visitCount
                                                            }
                                                        )}
                                                    </div>
                                                    <div className="bg-muted mt-1.5 h-2 w-full overflow-hidden rounded-full">
                                                        <div
                                                            className="bg-primary/70 h-full rounded-full transition-all"
                                                            style={{
                                                                width: `${pct}%`
                                                            }}
                                                        />
                                                    </div>
                                                </div>
                                            </button>
                                        );
                                    })}
                                </div>
                            ))}
                        </div>
                    </div>
                </ScrollArea>
            )}

            <Sheet
                open={Boolean(selectedWorld)}
                onOpenChange={(open) => {
                    if (!open) {
                        setSelectedWorld(null);
                    }
                }}
            >
                <SheetContent side="right" className="w-80 sm:max-w-sm">
                    <SheetHeader>
                        <SheetTitle className="text-left">
                            {selectedWorld ? (
                                <button
                                    type="button"
                                    className="text-left hover:underline"
                                    onClick={() =>
                                        openWorldDialog({
                                            worldId: selectedWorld.worldId
                                        })
                                    }
                                >
                                    {selectedWorld.worldName}
                                </button>
                            ) : null}
                        </SheetTitle>
                    </SheetHeader>

                    {selectedWorld ? (
                        <div className="mt-4 flex flex-col gap-3">
                            <div className="flex flex-wrap items-center gap-2">
                                <Badge variant="secondary" className="gap-1">
                                    <UsersIcon className="size-3" />
                                    {selectedWorld.uniqueFriends}
                                </Badge>
                                <Badge variant="outline" className="gap-1">
                                    <MapPinIcon className="size-3" />
                                    {selectedWorld.visitCount}
                                </Badge>
                            </div>

                            <div className="text-muted-foreground text-xs font-medium uppercase">
                                {t('hot_worlds.friends_who_visited')}
                            </div>

                            {isLoadingDetail ? (
                                <div className="flex justify-center py-8">
                                    <Spinner className="size-5" />
                                </div>
                            ) : friendDetail.length === 0 ? (
                                <div className="text-muted-foreground py-6 text-center text-xs">
                                    {t('hot_worlds.no_friend_data')}
                                </div>
                            ) : (
                                <ScrollArea className="max-h-[65vh]">
                                    <div className="flex flex-col gap-1">
                                        {friendDetail.map((friend) => (
                                            <button
                                                key={friend.userId}
                                                type="button"
                                                onClick={() =>
                                                    openUserDialog({
                                                        userId: friend.userId
                                                    })
                                                }
                                                className="hover:bg-accent flex w-full items-center justify-between rounded-md px-2.5 py-2 text-left text-sm"
                                            >
                                                <span className="truncate">
                                                    {friend.displayName}
                                                </span>
                                                <Badge
                                                    variant="secondary"
                                                    className="font-mono text-[11px]"
                                                >
                                                    {friend.visitCount}×
                                                </Badge>
                                            </button>
                                        ))}
                                    </div>
                                </ScrollArea>
                            )}
                        </div>
                    ) : null}
                </SheetContent>
            </Sheet>
        </PageScaffold>
    );
}
