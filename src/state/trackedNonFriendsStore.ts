import { create } from 'zustand';

import {
    commands,
    type TrackedNonFriendChangeCountOutput,
    type TrackedNonFriendFeedRowOutput,
    type TrackedNonFriendOutput
} from '@/platform/tauri/bindings';
import configRepository from '@/repositories/configRepository';
import { useRuntimeStore } from '@/state/runtimeStore';

const REFRESH_TTL_MS = 30 * 60 * 1000;
const LAST_REFRESH_KEY = 'vrcx_tracked_non_friends_last_refresh';
const AUTO_REMOVE_CONFIG_KEY = 'VRCX_trackedNonFriendsAutoRemoveOnFriendAdd';

function getLastRefreshTime(): number {
    try {
        const value = Number(localStorage.getItem(LAST_REFRESH_KEY));
        return Number.isFinite(value) ? value : 0;
    } catch {
        return 0;
    }
}

function setLastRefreshTime(time = Date.now()): void {
    try {
        localStorage.setItem(LAST_REFRESH_KEY, String(time));
    } catch {
        // Ignore storage failures
    }
}

function sleep(ms: number): Promise<void> {
    return new Promise((resolve) => {
        window.setTimeout(resolve, ms);
    });
}

function extractString(obj: unknown, key: string): string {
    if (!obj || typeof obj !== 'object') {
        return '';
    }
    const value = (obj as Record<string, unknown>)[key];
    return typeof value === 'string' ? value : '';
}

export interface TrackedNonFriendsState {
    ownerUserId: string;
    trackedList: TrackedNonFriendOutput[];
    trackedIds: Set<string>;
    changeCounts: Record<string, TrackedNonFriendChangeCountOutput>;
    feedRows: TrackedNonFriendFeedRowOutput[];
    autoRemoveOnFriendAdd: boolean;
    isLoading: boolean;
    isLoadingFeed: boolean;
    isRefreshing: boolean;
    loadTrackedNonFriends: (ownerUserId?: string) => Promise<void>;
    loadFeed: (ownerUserId?: string) => Promise<void>;
    addTrackedNonFriend: (
        userId: string,
        displayName?: string,
        location?: string
    ) => Promise<void>;
    removeTrackedNonFriend: (userId: string) => Promise<void>;
    toggleTrackedNonFriend: (
        userId: string,
        displayName?: string,
        location?: string
    ) => Promise<boolean>;
    setAutoRemoveOnFriendAdd: (enabled: boolean) => Promise<void>;
    refreshTrackedNonFriends: (options?: {
        force?: boolean;
    }) => Promise<boolean>;
    handleFriendAdded: (userId: string) => Promise<void>;
    reset: () => void;
}

function resolveOwnerId(explicitOwnerId?: string): string {
    return (
        explicitOwnerId?.trim() ||
        (useRuntimeStore.getState().auth.currentUserId ?? '').trim()
    );
}

export const useTrackedNonFriendsStore = create<TrackedNonFriendsState>(
    (set, get) => ({
        ownerUserId: '',
        trackedList: [],
        trackedIds: new Set<string>(),
        changeCounts: {},
        feedRows: [],
        autoRemoveOnFriendAdd: true,
        isLoading: false,
        isLoadingFeed: false,
        isRefreshing: false,

        async loadTrackedNonFriends(explicitOwnerId) {
            const ownerUserId = resolveOwnerId(explicitOwnerId);
            if (!ownerUserId) {
                get().reset();
                return;
            }
            set({ isLoading: true, ownerUserId });
            try {
                const [rows, autoRemove] = await Promise.all([
                    commands.appTrackedNonFriendsList(ownerUserId),
                    configRepository.getBool(AUTO_REMOVE_CONFIG_KEY, true)
                ]);
                const userIds = rows.map((row) => row.userId);
                const countRows = userIds.length
                    ? await commands.appTrackedNonFriendsChangeCounts(
                          ownerUserId,
                          userIds
                      )
                    : [];
                const changeCounts: Record<
                    string,
                    TrackedNonFriendChangeCountOutput
                > = {};
                for (const item of countRows) {
                    changeCounts[item.userId] = item;
                }
                set({
                    ownerUserId,
                    trackedList: rows,
                    trackedIds: new Set(userIds),
                    changeCounts,
                    autoRemoveOnFriendAdd: Boolean(autoRemove),
                    isLoading: false
                });
            } catch (error) {
                console.error('Failed to load tracked non-friends:', error);
                set({ isLoading: false });
            }
        },

        async loadFeed(explicitOwnerId) {
            const ownerUserId = resolveOwnerId(explicitOwnerId);
            const userIds = get().trackedList.map((row) => row.userId);
            if (!ownerUserId || userIds.length === 0) {
                set({ feedRows: [], isLoadingFeed: false });
                return;
            }
            set({ isLoadingFeed: true });
            try {
                const feedRows = await commands.appTrackedNonFriendsFeedList(
                    ownerUserId,
                    userIds,
                    500
                );
                set({ feedRows, isLoadingFeed: false });
            } catch (error) {
                console.error(
                    'Failed to load tracked non-friends feed:',
                    error
                );
                set({ isLoadingFeed: false });
            }
        },

        async addTrackedNonFriend(userId, displayName = '', location = '') {
            const ownerUserId = resolveOwnerId();
            const normalized = userId.trim();
            if (!ownerUserId || !normalized) {
                return;
            }
            await commands.appTrackedNonFriendsUpsert({
                ownerUserId,
                userId: normalized,
                displayName: displayName.trim(),
                location: location.trim()
            });
            await get().loadTrackedNonFriends(ownerUserId);
            await get().loadFeed(ownerUserId);
        },

        async removeTrackedNonFriend(userId) {
            const ownerUserId = resolveOwnerId();
            const normalized = userId.trim();
            if (!ownerUserId || !normalized) {
                return;
            }
            await commands.appTrackedNonFriendsRemove({
                ownerUserId,
                userId: normalized
            });
            await get().loadTrackedNonFriends(ownerUserId);
            await get().loadFeed(ownerUserId);
        },

        async toggleTrackedNonFriend(userId, displayName = '', location = '') {
            const normalized = userId.trim();
            if (!normalized) {
                return false;
            }
            if (get().trackedIds.has(normalized)) {
                await get().removeTrackedNonFriend(normalized);
                return false;
            }
            await get().addTrackedNonFriend(normalized, displayName, location);
            return true;
        },

        async setAutoRemoveOnFriendAdd(enabled) {
            set({ autoRemoveOnFriendAdd: enabled });
            await configRepository.setBool(AUTO_REMOVE_CONFIG_KEY, enabled);
        },

        async refreshTrackedNonFriends({ force = false } = {}) {
            const ownerUserId = resolveOwnerId();
            if (!ownerUserId) {
                return false;
            }
            if (!force && Date.now() - getLastRefreshTime() < REFRESH_TTL_MS) {
                return false;
            }
            if (get().isRefreshing) {
                return false;
            }

            set({ isRefreshing: true });
            try {
                await get().loadTrackedNonFriends(ownerUserId);
                const list = [...get().trackedList];
                if (list.length === 0) {
                    setLastRefreshTime();
                    return false;
                }
                for (let i = 0; i < list.length; i++) {
                    const entry = list[i];
                    if (i > 0) {
                        await sleep(250);
                    }
                    try {
                        const userResponse = await commands.appVrchatUserGet({
                            userId: entry.userId,
                            force: true
                        });
                        const userJson = JSON.parse(
                            userResponse.data || '{}'
                        ) as unknown;
                        const displayName =
                            extractString(userJson, 'displayName') ||
                            entry.displayName;
                        const status = extractString(userJson, 'status');
                        const statusDescription = extractString(
                            userJson,
                            'statusDescription'
                        );
                        let bio = extractString(userJson, 'bio');
                        if (!bio) {
                            try {
                                const profileResp =
                                    await commands.appVrchatUserProfileGet({
                                        userId: entry.userId
                                    });
                                const profileJson = JSON.parse(
                                    profileResp.data || '{}'
                                ) as unknown;
                                bio = extractString(profileJson, 'bio');
                            } catch {
                                // Fallback to empty bio if profile endpoint is unavailable
                            }
                        }
                        await commands.appTrackedNonFriendsRecordSnapshot({
                            ownerUserId,
                            userId: entry.userId,
                            displayName,
                            status,
                            statusDescription,
                            bio
                        });
                    } catch (error) {
                        console.warn(
                            `Failed to refresh tracked non-friend ${entry.userId}:`,
                            error
                        );
                    }
                }
                await get().loadTrackedNonFriends(ownerUserId);
                await get().loadFeed(ownerUserId);
                setLastRefreshTime();
                return true;
            } finally {
                set({ isRefreshing: false });
            }
        },

        async handleFriendAdded(userId) {
            const normalized = userId.trim();
            if (!normalized || !get().autoRemoveOnFriendAdd) {
                return;
            }
            if (get().trackedIds.has(normalized)) {
                await get().removeTrackedNonFriend(normalized);
            }
        },

        reset() {
            set({
                ownerUserId: '',
                trackedList: [],
                trackedIds: new Set<string>(),
                changeCounts: {},
                feedRows: [],
                isLoading: false,
                isLoadingFeed: false,
                isRefreshing: false
            });
        }
    })
);
