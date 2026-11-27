import { describe, expect, it } from 'vitest';

import {
    AUTO_ACCEPT_FRIEND_REASONS,
    computeTrustFlagsFromTags,
    normalizeAutoAcceptFriendTrustLevels,
    shouldAutoAcceptFriendRequest
} from './autoAcceptFriendRequest';

describe('autoAcceptFriendRequest', () => {
    it('falls back to all trust levels when stored selection is empty or invalid', () => {
        expect(normalizeAutoAcceptFriendTrustLevels(null)).toHaveLength(5);
        expect(normalizeAutoAcceptFriendTrustLevels([])).toHaveLength(5);
        expect(normalizeAutoAcceptFriendTrustLevels(['Invalid'])).toHaveLength(
            5
        );
        expect(
            normalizeAutoAcceptFriendTrustLevels(['Trusted User', 'Known User'])
        ).toEqual(['Trusted User', 'Known User']);
    });

    it('rejects trolls when excludeTrolls is enabled', () => {
        expect(
            shouldAutoAcceptFriendRequest({
                trustLevel: 'Trusted User',
                isTroll: true,
                trustLevels: ['Trusted User'],
                excludeTrolls: true
            })
        ).toEqual({
            accept: false,
            reason: AUTO_ACCEPT_FRIEND_REASONS.TROLL
        });
    });

    it('enforces minimum mutual count and unknown mutual count', () => {
        expect(
            shouldAutoAcceptFriendRequest({
                trustLevel: 'Known User',
                mutualFriendCount: null,
                trustLevels: ['Known User'],
                minMutualCount: 2
            })
        ).toEqual({
            accept: false,
            reason: AUTO_ACCEPT_FRIEND_REASONS.MUTUAL_UNKNOWN
        });

        expect(
            shouldAutoAcceptFriendRequest({
                trustLevel: 'Known User',
                mutualFriendCount: 1,
                trustLevels: ['Known User'],
                minMutualCount: 2
            })
        ).toEqual({
            accept: false,
            reason: AUTO_ACCEPT_FRIEND_REASONS.MUTUAL_COUNT
        });

        expect(
            shouldAutoAcceptFriendRequest({
                trustLevel: 'Known User',
                mutualFriendCount: 3,
                trustLevels: ['Known User'],
                minMutualCount: 2
            })
        ).toEqual({
            accept: true,
            reason: AUTO_ACCEPT_FRIEND_REASONS.OK
        });
    });

    it('computes trust level and troll flags from VRChat tags', () => {
        expect(computeTrustFlagsFromTags(['system_trust_veteran'])).toEqual({
            trustLevel: 'Trusted User',
            isTroll: false,
            isProbableTroll: false
        });
        expect(computeTrustFlagsFromTags(['system_probable_troll'])).toEqual({
            trustLevel: 'Visitor',
            isTroll: false,
            isProbableTroll: true
        });
    });
});
