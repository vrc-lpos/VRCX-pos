import type { TelemetryClientEvent } from './bindings';

export function queueTelemetryEvent(_event: TelemetryClientEvent): void {
    // Telemetry is permanently disabled in this local build.
}
