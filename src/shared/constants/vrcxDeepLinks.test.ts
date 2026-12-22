import { describe, expect, it } from 'vitest';

import {
    VRCX_OPEN_RELAY_ORIGIN,
    vrcxAvatarDeepLink,
    vrcxInstanceDeepLink,
    parseVrcxInstanceLink,
    vrcxWorldDeepLink
} from './vrcxDeepLinks';

const UUID = '12345678-1234-1234-1234-1234567890ab';

describe('vrcxDeepLinks', () => {
    it('disables instance, world, and avatar relay links in local build', () => {
        const input = {
            worldId: `wrld_${UUID}`,
            instanceId: `12345~private(usr_${UUID})~canRequestInvite~region(jp)~nonce(abc)`,
            shortName: 'token+with/symbols=',
            launchToken: 'secure/token+value='
        };
        expect(VRCX_OPEN_RELAY_ORIGIN).toBe('');
        expect(vrcxInstanceDeepLink(input)).toBe('');
        expect(vrcxWorldDeepLink(`wrld_${UUID}`)).toBe('');
        expect(vrcxAvatarDeepLink(`avtr_${UUID}`)).toBe('');
        expect(
            parseVrcxInstanceLink(
                `https://open.vrcx-0.dev/instance/wrld_${UUID}?instanceId=123`
            )
        ).toBeNull();
    });

    it('rejects ambiguous or malformed instance links', () => {
        const base = `https://open.vrcx-0.dev/instance/wrld_${UUID}`;
        for (const link of [
            base,
            `${base}?instanceId=`,
            `${base}?instanceId=123&instanceId=456`,
            `${base}?instanceId=123&shortName=a&shortName=b`,
            `${base}?instanceId=123&launchToken=a&launchToken=b`,
            `${base}?instanceId=123&launchToken=token%00`,
            `${base}?instanceId=123%26shortName%3Devil`,
            `${base}?instanceId=123%0a`,
            `${base}?instanceId=123#fragment`,
            `${base}/extra?instanceId=123`,
            `${base.replace('open.vrcx-0.dev', 'open.vrcx-0.dev.evil')}?instanceId=123`
        ]) {
            expect(parseVrcxInstanceLink(link), link).toBeNull();
        }
        expect(
            vrcxInstanceDeepLink({
                worldId: 'wrld_invalid',
                instanceId: '123',
                shortName: ''
            })
        ).toBe('');
    });
});
