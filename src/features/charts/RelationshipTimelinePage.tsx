import * as echarts from 'echarts';
import { RefreshCcwIcon, ZoomInIcon, ZoomOutIcon } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { PageScaffold } from '@/components/layout/PageScaffold';
import {
    commands,
    type RelationshipTimelineRowOutput
} from '@/platform/tauri/bindings';
import { getResolvedThemeMode } from '@/services/themeService';
import { useFriendRosterStore } from '@/state/friendRosterStore';
import { useRuntimeStore } from '@/state/runtimeStore';
import { useShellStore } from '@/state/shellStore';
import { Button } from '@/ui/shadcn/button';
import { Spinner } from '@/ui/shadcn/spinner';
import { Switch } from '@/ui/shadcn/switch';

import {
    aggregateFriendDaysToBuckets,
    buildPerBucketTopNPercentageSeries,
    computeZoomRange,
    type FriendDayEntry
} from './relationshipTimelineUtils';

const COLOR_PALETTE = [
    '#5470c6',
    '#91cc75',
    '#fac858',
    '#ee6666',
    '#73c0de',
    '#3ba272',
    '#fc8452',
    '#9a60b4',
    '#ea7ccc',
    '#17c0ac'
];

const DEFAULT_VISIBLE_BUCKETS = 10;

export function RelationshipTimelinePage() {
    const { t } = useTranslation();
    const currentUserId =
        useRuntimeStore((state) => state.auth.currentUserId) ?? '';
    const friendsById = useFriendRosterStore((state) => state.friendsById);
    const shellThemeMode = useShellStore((state) => state.themeMode);
    const isDark = getResolvedThemeMode(shellThemeMode) === 'dark';

    const [rawRows, setRawRows] = useState<RelationshipTimelineRowOutput[]>([]);
    const [isLoading, setIsLoading] = useState(false);
    const [friendCount, setFriendCount] = useState(5);
    const [showOthers, setShowOthers] = useState(false);
    const [showFriendsOnly, setShowFriendsOnly] = useState(false);
    const [scaleSlider, setScaleSlider] = useState(51);

    const chartRef = useRef<HTMLDivElement | null>(null);
    const chartInstanceRef = useRef<echarts.ECharts | null>(null);

    const bucketDays = useMemo(
        () => Math.max(1, Math.round(Math.pow(90, scaleSlider / 100))),
        [scaleSlider]
    );

    const loadData = useCallback(async () => {
        if (!currentUserId) {
            setRawRows([]);
            return;
        }
        setIsLoading(true);
        try {
            const rows =
                await commands.appRelationshipTimelineDataGet(currentUserId);
            setRawRows(rows);
        } catch (error) {
            console.error('Failed to load relationship timeline data:', error);
            setRawRows([]);
        } finally {
            setIsLoading(false);
        }
    }, [currentUserId]);

    useEffect(() => {
        void loadData();
    }, [loadData]);

    const perFriendDays = useMemo(() => {
        const map = new Map<string, FriendDayEntry>();
        for (const row of rawRows) {
            const epochDay = Math.floor(
                new Date(`${row.day}T00:00:00Z`).getTime() / 86_400_000
            );
            if (!Number.isFinite(epochDay)) {
                continue;
            }
            let entry = map.get(row.userId);
            if (!entry) {
                entry = { displayName: row.displayName, days: new Map() };
                map.set(row.userId, entry);
            }
            const prev = entry.days.get(epochDay) ?? {
                totalTime: 0,
                joinCount: 0
            };
            entry.days.set(epochDay, {
                totalTime: prev.totalTime + row.totalTime,
                joinCount: prev.joinCount + row.joinCount
            });
        }
        return map;
    }, [rawRows]);

    const chartData = useMemo(() => {
        let data = perFriendDays;
        if (showFriendsOnly) {
            const filtered = new Map<string, FriendDayEntry>();
            for (const [userId, entry] of data.entries()) {
                if (friendsById[userId]) {
                    filtered.set(userId, entry);
                }
            }
            data = filtered;
        }
        const aggregation = aggregateFriendDaysToBuckets(data, bucketDays);
        return buildPerBucketTopNPercentageSeries({
            aggregation,
            friendCount,
            showOthers,
            resolveDisplayName: (userId, fallback) => {
                const friend = friendsById[userId];
                const name =
                    typeof friend?.displayName === 'string'
                        ? friend.displayName
                        : '';
                return name || fallback || userId;
            },
            othersName: t('relationship_timeline.others'),
            colorPalette: COLOR_PALETTE
        });
    }, [
        perFriendDays,
        showFriendsOnly,
        friendsById,
        bucketDays,
        friendCount,
        showOthers,
        t
    ]);

    useEffect(() => {
        const el = chartRef.current;
        if (!el || !chartData) {
            return;
        }
        if (!chartInstanceRef.current) {
            chartInstanceRef.current = echarts.init(el);
        }
        const instance = chartInstanceRef.current;
        const zoom = computeZoomRange(
            chartData.bucketCount,
            null,
            DEFAULT_VISIBLE_BUCKETS
        );

        const textColor = isDark ? '#d4d4d8' : '#3f3f46';
        const splitLineColor = isDark
            ? 'rgba(255,255,255,0.08)'
            : 'rgba(0,0,0,0.08)';

        instance.setOption(
            {
                tooltip: {
                    trigger: 'axis',
                    axisPointer: { type: 'cross' },
                    valueFormatter: (val: unknown) => `${val}%`
                },
                legend: {
                    type: 'scroll',
                    top: 0,
                    textStyle: { color: textColor },
                    pageTextStyle: { color: textColor }
                },
                grid: {
                    left: 48,
                    right: 24,
                    top: 40,
                    bottom: 64
                },
                xAxis: {
                    type: 'category',
                    boundaryGap: false,
                    data: chartData.xLabels,
                    axisLabel: { color: textColor }
                },
                yAxis: {
                    type: 'value',
                    min: 0,
                    max: 100,
                    axisLabel: { formatter: '{value}%', color: textColor },
                    splitLine: { lineStyle: { color: splitLineColor } }
                },
                dataZoom: [
                    { type: 'inside', start: zoom.start, end: zoom.end },
                    {
                        type: 'slider',
                        start: zoom.start,
                        end: zoom.end,
                        textStyle: { color: textColor }
                    }
                ],
                series: chartData.series
            },
            true
        );

        const onResize = () => instance.resize();
        window.addEventListener('resize', onResize);
        return () => {
            window.removeEventListener('resize', onResize);
        };
    }, [chartData, isDark]);

    useEffect(() => {
        return () => {
            chartInstanceRef.current?.dispose();
            chartInstanceRef.current = null;
        };
    }, []);

    return (
        <PageScaffold className="flex flex-col gap-3 overflow-hidden p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h1 className="text-lg font-semibold tracking-tight">
                        {t('relationship_timeline.title')}
                    </h1>
                    <p className="text-muted-foreground text-xs">
                        {t('relationship_timeline.description')}
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-4 text-xs">
                    <label className="flex items-center gap-2">
                        <span className="text-muted-foreground">
                            {t('relationship_timeline.top_friends')}
                        </span>
                        <input
                            type="range"
                            min={1}
                            max={10}
                            step={1}
                            value={friendCount}
                            onChange={(e) =>
                                setFriendCount(Number(e.target.value))
                            }
                            className="accent-primary w-24"
                        />
                        <span className="w-4 text-right tabular-nums">
                            {friendCount}
                        </span>
                    </label>

                    <label className="flex items-center gap-2">
                        <span className="text-muted-foreground">
                            {t('relationship_timeline.show_others')}
                        </span>
                        <Switch
                            checked={showOthers}
                            onCheckedChange={setShowOthers}
                        />
                    </label>

                    <label className="flex items-center gap-2">
                        <span className="text-muted-foreground">
                            {t('relationship_timeline.show_friends_only')}
                        </span>
                        <Switch
                            checked={showFriendsOnly}
                            onCheckedChange={setShowFriendsOnly}
                        />
                    </label>

                    <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        disabled={isLoading}
                        onClick={() => void loadData()}
                        aria-label={t('common.actions.refresh')}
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
            ) : !chartData ? (
                <div className="text-muted-foreground flex flex-1 items-center justify-center text-sm">
                    {t('relationship_timeline.empty')}
                </div>
            ) : (
                <div className="bg-card flex min-h-0 flex-1 flex-col rounded-xl border p-3 shadow-sm">
                    <div ref={chartRef} className="min-h-0 w-full flex-1" />
                    <div className="flex items-center justify-end gap-2 pt-2 text-xs">
                        <ZoomOutIcon className="text-muted-foreground size-3.5" />
                        <input
                            type="range"
                            min={0}
                            max={100}
                            step={1}
                            value={scaleSlider}
                            onChange={(e) =>
                                setScaleSlider(Number(e.target.value))
                            }
                            className="accent-primary w-28"
                        />
                        <ZoomInIcon className="text-muted-foreground size-3.5" />
                        <span className="text-muted-foreground w-24 text-right tabular-nums">
                            {bucketDays}{' '}
                            {t('relationship_timeline.days_per_unit')}
                        </span>
                    </div>
                </div>
            )}
        </PageScaffold>
    );
}
