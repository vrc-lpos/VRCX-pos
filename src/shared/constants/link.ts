import { vrchatPasswordUrl, vrchatRegisterUrl } from './vrchatWebUrls';

export const AVTRDB_AVATAR_SEARCH_URL =
    'https://api.avtrdb.com/v3/avatar/search/vrcx';
export const OPENROUTER_API_BASE_URL = 'https://openrouter.ai/api/v1';

const links: Record<string, string> = {
    wiki: 'https://github.com/vrc-lpos/VRCX-pos/wiki',
    github: 'https://github.com/vrc-lpos/VRCX-pos',
    githubSponsors: 'https://github.com/sponsors/Map1en',
    afdian: 'https://ifdian.net/a/map1en_',
    kofi: 'https://ko-fi.com/map1en_',
    issues: 'https://github.com/vrc-lpos/VRCX-pos/issues',
    releases: 'https://github.com/vrc-lpos/VRCX-pos/releases',
    contributorsApi:
        'https://api.github.com/repos/vrc-lpos/VRCX-pos/contributors?per_page=100',
    license: 'https://github.com/vrc-lpos/VRCX-pos/blob/master/LICENSE',
    discord: 'https://discord.gg/fehKP3SVPN',
    vrchatStatus: 'https://status.vrchat.com/',
    vrchatDocsConfigurationFile:
        'https://docs.vrchat.com/docs/configuration-file',
    vrchatDocsLaunchOptions: 'https://docs.vrchat.com/docs/launch-options',
    vrchatPassword: vrchatPasswordUrl(),
    vrchatRegister: vrchatRegisterUrl(),
    communityThemesRepository:
        'https://github.com/Map1en/VRCX-0-Community-Themes',
    communityThemesIndex:
        'https://raw.githubusercontent.com/Map1en/VRCX-0-Community-Themes/master/themes/index.json',
    communityThemesStatsApi: ''
};

export { links };
