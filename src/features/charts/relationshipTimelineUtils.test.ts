import { describe, expect, it } from 'vitest';

import {
    aggregateFriendDaysToBuckets,
    buildPerBucketTopNPercentageSeries,
    computeZoomRange,
    type FriendDayEntry
} from './relationshipTimelineUtils';

describe('relationshipTimelineUtils', () => {
    it('aggregates daily rows into buckets and computes top-N percentages', () => {
        const map = new Map<string, FriendDayEntry>([
            [
                'usr_a',
                {
                    displayName: 'Alice',
                    days: new Map([[100, { totalTime: 600_000, joinCount: 1 }]])
                }
            ],
            [
                'usr_b',
                {
                    displayName: 'Bob',
                    days: new Map([[100, { totalTime: 300_000, joinCount: 0 }]])
                }
            ]
        ]);
        const aggregation = aggregateFriendDaysToBuckets(map, 1);
        expect(aggregation?.bucketCount).toBe(1);

        const chart = buildPerBucketTopNPercentageSeries({
            aggregation,
            friendCount: 1,
            showOthers: true,
            resolveDisplayName: (_id, name) => name || '',
            othersName: 'Others',
            colorPalette: ['#5470c6']
        });
        expect(chart?.series).toHaveLength(2);
        expect(chart?.series[0].name).toBe('Others');
        expect(chart?.series[1].name).toBe('Alice');
        expect(
            (chart?.series[0].data[0] ?? 0) + (chart?.series[1].data[0] ?? 0)
        ).toBeCloseTo(100, 1);
    });

    it('computes default zoom range for trailing buckets', () => {
        expect(computeZoomRange(5, null, 10)).toEqual({ start: 0, end: 100 });
        expect(computeZoomRange(20, null, 10)).toEqual({
            start: 50,
            end: 100
        });
    });
});
