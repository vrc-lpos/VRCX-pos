import { commands } from '@/platform/tauri/bindings';

type MutualGraphMeta = {
    lastFetchedAt: string | null;
    optedOut: boolean;
    totalCount: number | null;
};

async function getSnapshot(userId: string): Promise<{
    snapshot: Map<string, string[]>;
    meta: Map<string, MutualGraphMeta>;
}> {
    const normalizedUserId = userId.trim();
    const [{ friendIds, links, meta: metaRows }, manualRelations] =
        await Promise.all([
            commands.appMutualGraphSnapshotGet(normalizedUserId),
            commands.appManualRelationsList(normalizedUserId).catch(() => [])
        ]);

    const snapshot = new Map<string, string[]>();
    const meta = new Map<string, MutualGraphMeta>();

    for (const friendId of friendIds) {
        if (friendId && !snapshot.has(friendId)) {
            snapshot.set(friendId, []);
        }
    }

    for (const row of links) {
        const friendId = row.friendId;
        const mutualId = row.mutualId;
        if (!friendId || !mutualId) {
            continue;
        }

        const mutualIds = snapshot.get(friendId) ?? [];
        mutualIds.push(mutualId);
        snapshot.set(friendId, mutualIds);
    }

    for (const rel of manualRelations) {
        const a = rel.userIdA?.trim();
        const b = rel.userIdB?.trim();
        if (!a || !b || a === b) {
            continue;
        }
        const listA = snapshot.get(a) ?? [];
        if (!listA.includes(b)) {
            listA.push(b);
            snapshot.set(a, listA);
        }
        const listB = snapshot.get(b) ?? [];
        if (!listB.includes(a)) {
            listB.push(a);
            snapshot.set(b, listB);
        }
    }

    for (const row of metaRows) {
        const friendId = row.friendId;
        if (!friendId) {
            continue;
        }

        meta.set(friendId, {
            lastFetchedAt: row.lastFetchedAt || null,
            optedOut: row.optedOut,
            totalCount: row.totalCount
        });
    }

    return {
        snapshot,
        meta
    };
}

const mutualGraphPersistenceRepository = Object.freeze({
    getSnapshot
});

export default mutualGraphPersistenceRepository;
