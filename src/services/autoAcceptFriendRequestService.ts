import { commands } from '@/platform/tauri/bindings';
import configRepository from '@/repositories/configRepository';
import i18n from '@/services/i18nService';
import { acceptFriendRequestNotification } from '@/services/notificationActionService';
import { toast } from '@/services/toastService';
import {
    computeTrustFlagsFromTags,
    normalizeAutoAcceptFriendTrustLevels,
    shouldAutoAcceptFriendRequest
} from '@/shared/utils/autoAcceptFriendRequest';
import { useFriendRosterStore } from '@/state/friendRosterStore';
import { useRuntimeStore } from '@/state/runtimeStore';

export const AUTO_ACCEPT_FRIEND_CONFIG_KEYS = {
    enabled: 'VRCX_autoAcceptFriendRequests',
    trustLevels: 'VRCX_autoAcceptFriendTrustLevels',
    minMutualCount: 'VRCX_autoAcceptFriendMinMutualCount',
    excludeTrolls: 'VRCX_autoAcceptFriendExcludeTrolls',
    delaySeconds: 'VRCX_autoAcceptFriendDelaySeconds'
} as const;

export type AutoAcceptFriendConfig = {
    enabled: boolean;
    trustLevels: string[];
    minMutualCount: number;
    excludeTrolls: boolean;
    delaySeconds: number;
};

const pendingNotificationIds = new Set<string>();

function sleep(ms: number): Promise<void> {
    return new Promise((resolve) => {
        window.setTimeout(resolve, ms);
    });
}

export async function loadAutoAcceptFriendConfig(): Promise<AutoAcceptFriendConfig> {
    const [
        enabled,
        trustLevelsRaw,
        minMutualCount,
        excludeTrolls,
        delaySeconds
    ] = await Promise.all([
        configRepository.getBool(AUTO_ACCEPT_FRIEND_CONFIG_KEYS.enabled, false),
        configRepository.getString(
            AUTO_ACCEPT_FRIEND_CONFIG_KEYS.trustLevels,
            '[]'
        ),
        configRepository.getInt(
            AUTO_ACCEPT_FRIEND_CONFIG_KEYS.minMutualCount,
            0
        ),
        configRepository.getBool(
            AUTO_ACCEPT_FRIEND_CONFIG_KEYS.excludeTrolls,
            true
        ),
        configRepository.getInt(AUTO_ACCEPT_FRIEND_CONFIG_KEYS.delaySeconds, 0)
    ]);
    let parsedLevels: unknown = null;
    try {
        parsedLevels = JSON.parse(trustLevelsRaw);
    } catch {
        parsedLevels = null;
    }
    return {
        enabled: Boolean(enabled),
        trustLevels: normalizeAutoAcceptFriendTrustLevels(parsedLevels),
        minMutualCount: Math.max(0, Number(minMutualCount) || 0),
        excludeTrolls: Boolean(excludeTrolls),
        delaySeconds: Math.max(0, Number(delaySeconds) || 0)
    };
}

export async function maybeAutoAcceptFriendRequestNotification(
    notification: Record<string, unknown>
): Promise<void> {
    const notificationId =
        typeof notification.id === 'string' ? notification.id.trim() : '';
    const senderUserId =
        typeof notification.senderUserId === 'string'
            ? notification.senderUserId.trim()
            : '';
    const senderUsername =
        typeof notification.senderUsername === 'string'
            ? notification.senderUsername.trim()
            : '';

    if (!notificationId || !senderUserId) {
        return;
    }
    if (pendingNotificationIds.has(notificationId)) {
        return;
    }

    const config = await loadAutoAcceptFriendConfig();
    if (!config.enabled) {
        return;
    }

    const currentUserId = (
        useRuntimeStore.getState().auth.currentUserId ?? ''
    ).trim();
    const friendsById = useFriendRosterStore.getState().friendsById;
    if (senderUserId === currentUserId || Boolean(friendsById[senderUserId])) {
        return;
    }

    pendingNotificationIds.add(notificationId);
    try {
        let senderJson: Record<string, unknown> | null = null;
        try {
            const response = await commands.appVrchatUserGet({
                userId: senderUserId,
                force: true
            });
            const parsed = JSON.parse(response.data || '{}') as unknown;
            if (parsed && typeof parsed === 'object') {
                senderJson = parsed as Record<string, unknown>;
            }
        } catch (error) {
            console.warn(
                `Auto-accept friend request: failed to fetch user ${senderUserId}`,
                error
            );
        }

        let mutualFriendCount: number | null = null;
        if (config.minMutualCount > 0) {
            try {
                const mutualResp = await commands.appUserMutualFriendsListGet({
                    userId: senderUserId
                });
                mutualFriendCount = mutualResp.rows.length;
            } catch (error) {
                console.warn(
                    `Auto-accept friend request: failed to fetch mutual friends for ${senderUserId}`,
                    error
                );
            }
        }

        const { trustLevel, isTroll, isProbableTroll } =
            computeTrustFlagsFromTags(senderJson?.tags);
        const decision = shouldAutoAcceptFriendRequest({
            trustLevel,
            isTroll,
            isProbableTroll,
            mutualFriendCount,
            trustLevels: config.trustLevels,
            minMutualCount: config.minMutualCount,
            excludeTrolls: config.excludeTrolls
        });
        if (!decision.accept) {
            return;
        }

        if (config.delaySeconds > 0) {
            await sleep(config.delaySeconds * 1000);
            const refreshedConfig = await loadAutoAcceptFriendConfig();
            if (!refreshedConfig.enabled) {
                return;
            }
        }

        const displayName =
            (typeof senderJson?.displayName === 'string' &&
                senderJson.displayName) ||
            senderUsername ||
            senderUserId;

        await acceptFriendRequestNotification({
            notification: {
                id: notificationId,
                senderUserId,
                senderUsername: displayName
            },
            targetUser: {
                displayName
            }
        });

        toast.add({
            type: 'info',
            title: i18n.t('auto_accept_friend_request.accepted_toast', {
                name: displayName
            })
        });
    } catch (error) {
        console.warn('Auto-accept friend request failed:', error);
    } finally {
        pendingNotificationIds.delete(notificationId);
    }
}
