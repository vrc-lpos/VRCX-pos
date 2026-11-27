import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import configRepository from '@/repositories/configRepository';
import {
    AUTO_ACCEPT_FRIEND_CONFIG_KEYS,
    loadAutoAcceptFriendConfig,
    type AutoAcceptFriendConfig
} from '@/services/autoAcceptFriendRequestService';
import { AUTO_ACCEPT_FRIEND_TRUST_LEVELS } from '@/shared/utils/autoAcceptFriendRequest';
import {
    Field,
    FieldDescription,
    FieldGroup,
    FieldLabel,
    FieldLegend,
    FieldSet
} from '@/ui/shadcn/field';
import { Switch } from '@/ui/shadcn/switch';

import { CompactCheckList } from './AutomationRuleLayout';

const MIN_MUTUAL_OPTIONS = [0, 1, 2, 3, 5, 10, 20];
const DELAY_OPTIONS = [0, 3, 5, 10, 15, 30, 60];

export function AutoAcceptFriendRulesSection() {
    const { t } = useTranslation();
    const [loading, setLoading] = useState(true);
    const [config, setConfig] = useState<AutoAcceptFriendConfig>({
        enabled: false,
        trustLevels: AUTO_ACCEPT_FRIEND_TRUST_LEVELS.map((x) => x.value),
        minMutualCount: 0,
        excludeTrolls: true,
        delaySeconds: 0
    });

    useEffect(() => {
        let active = true;
        void loadAutoAcceptFriendConfig()
            .then((loaded) => {
                if (active) {
                    setConfig(loaded);
                }
            })
            .catch(() => {
                // Keep defaults when Tauri config store is unavailable (e.g. unit tests)
            })
            .finally(() => {
                if (active) {
                    setLoading(false);
                }
            });
        return () => {
            active = false;
        };
    }, []);

    const trustLevelOptions = AUTO_ACCEPT_FRIEND_TRUST_LEVELS.map((item) => ({
        value: item.value,
        label: t(item.labelKey)
    }));

    function updateField<K extends keyof AutoAcceptFriendConfig>(
        key: K,
        value: AutoAcceptFriendConfig[K]
    ) {
        setConfig((prev) => ({ ...prev, [key]: value }));
        if (key === 'enabled') {
            void configRepository.setBool(
                AUTO_ACCEPT_FRIEND_CONFIG_KEYS.enabled,
                Boolean(value)
            );
        } else if (key === 'trustLevels') {
            void configRepository.setString(
                AUTO_ACCEPT_FRIEND_CONFIG_KEYS.trustLevels,
                JSON.stringify(value)
            );
        } else if (key === 'minMutualCount') {
            void configRepository.setInt(
                AUTO_ACCEPT_FRIEND_CONFIG_KEYS.minMutualCount,
                Number(value) || 0
            );
        } else if (key === 'excludeTrolls') {
            void configRepository.setBool(
                AUTO_ACCEPT_FRIEND_CONFIG_KEYS.excludeTrolls,
                Boolean(value)
            );
        } else if (key === 'delaySeconds') {
            void configRepository.setInt(
                AUTO_ACCEPT_FRIEND_CONFIG_KEYS.delaySeconds,
                Number(value) || 0
            );
        }
    }

    return (
        <FieldSet className="bg-card/40 rounded-lg border p-3">
            <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                    <FieldLegend variant="label">
                        {t('auto_accept_friend_request.title')}
                    </FieldLegend>
                    <FieldDescription>
                        {t('auto_accept_friend_request.description')}
                    </FieldDescription>
                </div>
                <Switch
                    checked={config.enabled}
                    disabled={loading}
                    onCheckedChange={(checked) =>
                        updateField('enabled', checked)
                    }
                />
            </div>

            <FieldGroup
                className={`mt-3 gap-3 ${!config.enabled ? 'opacity-65' : ''}`}
            >
                <Field>
                    <FieldLabel>
                        {t('auto_accept_friend_request.trust_levels')}
                    </FieldLabel>
                    <CompactCheckList
                        values={config.trustLevels}
                        options={trustLevelOptions}
                        disabled={loading || !config.enabled}
                        onChange={(next) => updateField('trustLevels', next)}
                    />
                </Field>

                <div className="grid grid-cols-2 gap-3">
                    <Field>
                        <FieldLabel>
                            {t('auto_accept_friend_request.min_mutual')}
                        </FieldLabel>
                        <select
                            value={config.minMutualCount}
                            disabled={loading || !config.enabled}
                            onChange={(e) =>
                                updateField(
                                    'minMutualCount',
                                    Number(e.target.value)
                                )
                            }
                            className="border-input bg-background h-8 rounded-md border px-2 text-xs"
                        >
                            {MIN_MUTUAL_OPTIONS.map((count) => (
                                <option key={count} value={count}>
                                    {count === 0
                                        ? t(
                                              'auto_accept_friend_request.no_limit'
                                          )
                                        : t(
                                              'auto_accept_friend_request.min_mutual_value',
                                              { count }
                                          )}
                                </option>
                            ))}
                        </select>
                    </Field>

                    <Field>
                        <FieldLabel>
                            {t('auto_accept_friend_request.delay_seconds')}
                        </FieldLabel>
                        <select
                            value={config.delaySeconds}
                            disabled={loading || !config.enabled}
                            onChange={(e) =>
                                updateField(
                                    'delaySeconds',
                                    Number(e.target.value)
                                )
                            }
                            className="border-input bg-background h-8 rounded-md border px-2 text-xs"
                        >
                            {DELAY_OPTIONS.map((seconds) => (
                                <option key={seconds} value={seconds}>
                                    {seconds === 0
                                        ? t(
                                              'auto_accept_friend_request.immediate'
                                          )
                                        : `${seconds}s`}
                                </option>
                            ))}
                        </select>
                    </Field>
                </div>

                <label className="flex items-center justify-between gap-2 text-xs">
                    <span>
                        {t('auto_accept_friend_request.exclude_trolls')}
                    </span>
                    <Switch
                        checked={config.excludeTrolls}
                        disabled={loading || !config.enabled}
                        onCheckedChange={(checked) =>
                            updateField('excludeTrolls', checked)
                        }
                    />
                </label>
            </FieldGroup>
        </FieldSet>
    );
}
