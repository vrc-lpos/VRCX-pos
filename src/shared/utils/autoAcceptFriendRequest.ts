export const AUTO_ACCEPT_FRIEND_TRUST_LEVELS = [
    {
        value: 'Visitor',
        labelKey: 'view.settings.appearance.user_colors.trust_levels.visitor'
    },
    {
        value: 'New User',
        labelKey: 'view.settings.appearance.user_colors.trust_levels.new_user'
    },
    {
        value: 'User',
        labelKey: 'view.settings.appearance.user_colors.trust_levels.user'
    },
    {
        value: 'Known User',
        labelKey: 'view.settings.appearance.user_colors.trust_levels.known_user'
    },
    {
        value: 'Trusted User',
        labelKey:
            'view.settings.appearance.user_colors.trust_levels.trusted_user'
    }
] as const;

export const AUTO_ACCEPT_FRIEND_TRUST_LEVEL_VALUES: string[] =
    AUTO_ACCEPT_FRIEND_TRUST_LEVELS.map((entry) => entry.value);

export const AUTO_ACCEPT_FRIEND_REASONS = {
    OK: 'ok',
    TRUST_LEVEL: 'trust-level',
    TROLL: 'troll',
    MUTUAL_COUNT: 'mutual-count',
    MUTUAL_UNKNOWN: 'mutual-unknown'
} as const;

export type AutoAcceptFriendReason =
    (typeof AUTO_ACCEPT_FRIEND_REASONS)[keyof typeof AUTO_ACCEPT_FRIEND_REASONS];

export function normalizeAutoAcceptFriendTrustLevels(value: unknown): string[] {
    if (!Array.isArray(value)) {
        return [...AUTO_ACCEPT_FRIEND_TRUST_LEVEL_VALUES];
    }
    const filtered = value.filter(
        (entry): entry is string =>
            typeof entry === 'string' &&
            AUTO_ACCEPT_FRIEND_TRUST_LEVEL_VALUES.includes(entry)
    );
    if (filtered.length === 0) {
        return [...AUTO_ACCEPT_FRIEND_TRUST_LEVEL_VALUES];
    }
    return filtered;
}

export function computeTrustFlagsFromTags(tags: unknown): {
    trustLevel: string;
    isTroll: boolean;
    isProbableTroll: boolean;
} {
    const list = Array.isArray(tags)
        ? tags.filter((tag): tag is string => typeof tag === 'string')
        : [];
    const set = new Set(list);
    const isTroll = set.has('system_troll');
    const isProbableTroll = set.has('system_probable_troll') && !isTroll;
    let trustLevel = 'Visitor';
    if (set.has('system_trust_veteran')) {
        trustLevel = 'Trusted User';
    } else if (set.has('system_trust_trusted')) {
        trustLevel = 'Known User';
    } else if (set.has('system_trust_known')) {
        trustLevel = 'User';
    } else if (set.has('system_trust_basic')) {
        trustLevel = 'New User';
    }
    return { trustLevel, isTroll, isProbableTroll };
}

export function shouldAutoAcceptFriendRequest({
    trustLevel = '',
    isTroll = false,
    isProbableTroll = false,
    mutualFriendCount = null,
    trustLevels = [],
    minMutualCount = 0,
    excludeTrolls = true
}: {
    trustLevel?: string;
    isTroll?: boolean;
    isProbableTroll?: boolean;
    mutualFriendCount?: number | null;
    trustLevels?: string[];
    minMutualCount?: number;
    excludeTrolls?: boolean;
}): { accept: boolean; reason: AutoAcceptFriendReason } {
    if (excludeTrolls && (isTroll || isProbableTroll)) {
        return {
            accept: false,
            reason: AUTO_ACCEPT_FRIEND_REASONS.TROLL
        };
    }

    const allowedLevels = Array.isArray(trustLevels) ? trustLevels : [];
    if (allowedLevels.length === 0 || !allowedLevels.includes(trustLevel)) {
        return {
            accept: false,
            reason: AUTO_ACCEPT_FRIEND_REASONS.TRUST_LEVEL
        };
    }

    const minimum = Number(minMutualCount) || 0;
    if (minimum > 0) {
        if (
            typeof mutualFriendCount !== 'number' ||
            Number.isNaN(mutualFriendCount)
        ) {
            return {
                accept: false,
                reason: AUTO_ACCEPT_FRIEND_REASONS.MUTUAL_UNKNOWN
            };
        }
        if (mutualFriendCount < minimum) {
            return {
                accept: false,
                reason: AUTO_ACCEPT_FRIEND_REASONS.MUTUAL_COUNT
            };
        }
    }

    return {
        accept: true,
        reason: AUTO_ACCEPT_FRIEND_REASONS.OK
    };
}
