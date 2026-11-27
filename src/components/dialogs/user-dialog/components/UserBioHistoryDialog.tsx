import { ChevronDownIcon } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import {
    commands,
    type TrackedNonFriendFeedRowOutput
} from '@/platform/tauri/bindings';
import { useRuntimeStore } from '@/state/runtimeStore';
import { Button } from '@/ui/shadcn/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle
} from '@/ui/shadcn/dialog';
import { ScrollArea } from '@/ui/shadcn/scroll-area';
import { Spinner } from '@/ui/shadcn/spinner';

type DayGroup = {
    day: string;
    items: TrackedNonFriendFeedRowOutput[];
};

type MonthGroup = {
    month: string;
    days: DayGroup[];
};

function formatTime(iso: string): string {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) {
        return iso;
    }
    return date.toLocaleTimeString();
}

export function UserBioHistoryDialog({
    open,
    onOpenChange,
    userId,
    displayName
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    userId: string;
    displayName: string;
}) {
    const { t } = useTranslation();
    const currentUserId =
        useRuntimeStore((state) => state.auth.currentUserId) ?? '';
    const [loading, setLoading] = useState(false);
    const [rows, setRows] = useState<TrackedNonFriendFeedRowOutput[]>([]);
    const [expandedIds, setExpandedIds] = useState<Set<string>>(
        () => new Set()
    );

    useEffect(() => {
        if (!open || !currentUserId || !userId) {
            return;
        }
        let active = true;
        setLoading(true);
        commands
            .appTrackedNonFriendsFeedList(currentUserId, [userId], 300)
            .then((result) => {
                if (!active) {
                    return;
                }
                const bioRows = result.filter((row) => row.kind === 'Bio');
                setRows(bioRows);
                if (bioRows.length > 0) {
                    setExpandedIds(
                        new Set([`${bioRows[0].id}-${bioRows[0].createdAt}`])
                    );
                }
            })
            .catch((error) => {
                console.error('Failed to load bio history:', error);
                if (active) {
                    setRows([]);
                }
            })
            .finally(() => {
                if (active) {
                    setLoading(false);
                }
            });
        return () => {
            active = false;
        };
    }, [open, currentUserId, userId]);

    const grouped = useMemo<MonthGroup[]>(() => {
        const monthMap = new Map<
            string,
            Map<string, TrackedNonFriendFeedRowOutput[]>
        >();
        for (const row of rows) {
            const month = row.createdAt.slice(0, 7) || 'Unknown';
            const day = row.createdAt.slice(0, 10) || 'Unknown';
            let dayMap = monthMap.get(month);
            if (!dayMap) {
                dayMap = new Map();
                monthMap.set(month, dayMap);
            }
            const list = dayMap.get(day) ?? [];
            list.push(row);
            dayMap.set(day, list);
        }
        return [...monthMap.entries()].map(([month, dayMap]) => ({
            month,
            days: [...dayMap.entries()].map(([day, items]) => ({ day, items }))
        }));
    }, [rows]);

    function toggleExpanded(key: string) {
        setExpandedIds((prev) => {
            const next = new Set(prev);
            if (next.has(key)) {
                next.delete(key);
            } else {
                next.add(key);
            }
            return next;
        });
    }

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="flex max-h-[82vh] flex-col overflow-hidden sm:max-w-xl">
                <DialogHeader>
                    <DialogTitle>{t('bio_history.title')}</DialogTitle>
                    <DialogDescription>
                        {displayName || userId}
                    </DialogDescription>
                </DialogHeader>

                <ScrollArea className="min-h-0 flex-1 pr-3">
                    {loading ? (
                        <div className="flex justify-center py-10">
                            <Spinner className="size-6" />
                        </div>
                    ) : grouped.length === 0 ? (
                        <div className="text-muted-foreground py-10 text-center text-sm">
                            {t('bio_history.empty')}
                        </div>
                    ) : (
                        <div className="space-y-4 py-2">
                            {grouped.map((monthGroup) => (
                                <div
                                    key={monthGroup.month}
                                    className="space-y-3"
                                >
                                    <div className="bg-background/95 border-primary text-primary sticky top-0 z-10 border-l-2 px-2 py-1 text-sm font-semibold backdrop-blur">
                                        {monthGroup.month}
                                    </div>
                                    {monthGroup.days.map((dayGroup) => (
                                        <div
                                            key={dayGroup.day}
                                            className="ml-2 space-y-2"
                                        >
                                            <div className="text-muted-foreground flex items-center gap-2 px-1 text-xs">
                                                <div className="bg-border h-px flex-1" />
                                                <span>{dayGroup.day}</span>
                                                <div className="bg-border h-px flex-1" />
                                            </div>
                                            {dayGroup.items.map((item) => {
                                                const key = `${item.id}-${item.createdAt}`;
                                                const expanded =
                                                    expandedIds.has(key);
                                                return (
                                                    <button
                                                        key={key}
                                                        type="button"
                                                        className="hover:bg-accent/40 block w-full cursor-pointer rounded-md border p-3 text-left text-xs transition-colors"
                                                        onClick={() =>
                                                            toggleExpanded(key)
                                                        }
                                                    >
                                                        <div className="text-muted-foreground mb-1.5 flex items-center justify-between font-mono">
                                                            <span>
                                                                {formatTime(
                                                                    item.createdAt
                                                                )}
                                                            </span>
                                                            <ChevronDownIcon
                                                                className={`size-3.5 transition-transform ${
                                                                    expanded
                                                                        ? 'rotate-180'
                                                                        : ''
                                                                }`}
                                                            />
                                                        </div>
                                                        {!expanded ? (
                                                            <div className="text-muted-foreground truncate">
                                                                {item.bio ||
                                                                    '-'}
                                                            </div>
                                                        ) : (
                                                            <div className="mt-2 space-y-2">
                                                                <div>
                                                                    <div className="text-muted-foreground mb-0.5 text-[11px] font-medium">
                                                                        {t(
                                                                            'bio_history.current'
                                                                        )}
                                                                    </div>
                                                                    <pre className="bg-muted/40 rounded p-2 font-sans leading-relaxed whitespace-pre-wrap">
                                                                        {item.bio ||
                                                                            '-'}
                                                                    </pre>
                                                                </div>
                                                                {item.previousBio ? (
                                                                    <div>
                                                                        <div className="text-muted-foreground mb-0.5 text-[11px] font-medium">
                                                                            {t(
                                                                                'bio_history.previous'
                                                                            )}
                                                                        </div>
                                                                        <pre className="bg-muted/20 text-muted-foreground rounded p-2 font-sans leading-relaxed whitespace-pre-wrap">
                                                                            {
                                                                                item.previousBio
                                                                            }
                                                                        </pre>
                                                                    </div>
                                                                ) : null}
                                                            </div>
                                                        )}
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    ))}
                                </div>
                            ))}
                        </div>
                    )}
                </ScrollArea>

                <DialogFooter>
                    <Button
                        type="button"
                        variant="outline"
                        onClick={() => onOpenChange(false)}
                    >
                        {t('common.actions.close')}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
