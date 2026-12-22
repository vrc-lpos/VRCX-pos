import { useEffect } from 'react';

import { toast } from '@/services/toastService';
import { UPDATE_AVAILABLE_TOAST_ID } from '@/services/updateInstallService';
import { useRuntimeStore } from '@/state/runtimeStore';

type UpdateLoopState = ReturnType<
    typeof useRuntimeStore.getState
>['updateLoop'];
type UpdateLoopRelease = NonNullable<UpdateLoopState['latestUpdaterRelease']>;

function getLatestUpdaterDisplayVersion(release: UpdateLoopRelease) {
    return (
        (
            release.latestVersion ||
            release.displayVersion ||
            release.canonicalVersion ||
            release.tagName
        ).trim() || '-'
    );
}

function formatUpdateVersion(version: string) {
    if (!version || version === '-') {
        return version;
    }
    return version.replace(/^v/i, '');
}

function isDownloadedUpdateReady({
    latestUpdaterRelease,
    autoDownloadState,
    downloadedVersion
}: {
    latestUpdaterRelease: UpdateLoopRelease;
    autoDownloadState: UpdateLoopState['autoDownloadState'];
    downloadedVersion: UpdateLoopState['downloadedVersion'];
}) {
    const latestVersion = latestUpdaterRelease.canonicalVersion;
    return (
        autoDownloadState === 'downloaded' &&
        Boolean(latestVersion) &&
        downloadedVersion === latestVersion
    );
}

export function showUpdateAvailableToast({
    latestUpdaterRelease,
    t,
    onUpdate
}: {
    latestUpdaterRelease: UpdateLoopRelease;
    t: (key: string, values?: Record<string, unknown>) => string;
    onUpdate: () => void;
}) {
    toast.add({
        type: 'info',
        title: t('service.background_maintenance.label.vrcx_update_available'),
        id: UPDATE_AVAILABLE_TOAST_ID,
        description: formatUpdateVersion(
            getLatestUpdaterDisplayVersion(latestUpdaterRelease)
        ),
        timeout: 0,
        position: 'bottom-right',
        actionProps: { children: t('nav_menu.update'), onClick: onUpdate },
        data: { icon: null, closeButton: true }
    });
}

export function showUpdateReadyToast({
    latestUpdaterRelease,
    t,
    onUpdate
}: {
    latestUpdaterRelease: UpdateLoopRelease;
    t: (key: string, values?: Record<string, unknown>) => string;
    onUpdate: () => void;
}) {
    const version = formatUpdateVersion(
        getLatestUpdaterDisplayVersion(latestUpdaterRelease)
    );
    toast.add({
        type: 'success',
        title: t('dialog.vrcx_updater.ready_for_update', {
            value: version
        }),
        id: UPDATE_AVAILABLE_TOAST_ID,
        description: undefined,
        timeout: 0,
        position: 'bottom-right',
        actionProps: {
            children: t('nav_menu.update'),
            onClick: onUpdate
        },
        data: { closeButton: true }
    });
}

export function UpdateAvailableToastHost(): null {
    useEffect(() => {
        toast.close(UPDATE_AVAILABLE_TOAST_ID);
        return undefined;
    }, []);

    return null;
}
