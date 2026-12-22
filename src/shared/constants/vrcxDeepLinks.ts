import { isAvatarId, isWorldId } from './vrchatIds';

export const VRCX_OPEN_RELAY_ORIGIN = '';

export interface VrcxInstanceLink {
    worldId: string;
    instanceId: string;
    shortName: string;
    launchToken?: string;
}

export function isVrcxInstanceLink(input: VrcxInstanceLink): boolean {
    return (
        isWorldId(input.worldId) &&
        input.worldId === input.worldId.trim() &&
        Boolean(input.instanceId) &&
        !/[\s:/?#&]/.test(input.instanceId) &&
        !/\s/.test(input.shortName + (input.launchToken || '')) &&
        !Array.from(
            input.instanceId + input.shortName + (input.launchToken || '')
        ).some((character) => {
            const code = character.charCodeAt(0);
            return code < 32 || (code >= 127 && code <= 159);
        })
    );
}

export function vrcxInstanceDeepLink(_input: VrcxInstanceLink): string {
    return '';
}

export function parseVrcxInstanceLink(_input: string): VrcxInstanceLink | null {
    return null;
}

export function vrcxWorldDeepLink(_worldId: string): string {
    return '';
}

export function vrcxAvatarDeepLink(_avatarId: string): string {
    return '';
}
