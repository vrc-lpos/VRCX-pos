import type { TelemetryClientEvent } from '@/platform/tauri/bindings';

export function recordTelemetryEvent(_event: TelemetryClientEvent): void {
    // Telemetry is permanently removed.
}

export async function submitTelemetryFeedback(_content: string): Promise<void> {
    throw new Error('Telemetry is disabled.');
}
