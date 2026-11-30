package io.github.sanadhamadd.uptimemonitor.monitor;

import java.time.Instant;

/**
 * A monitor going down, or coming back up.
 *
 * @param message what the check that caused the change found
 */
public record StatusChange(
        Long monitorId,
        String monitorName,
        String url,
        MonitorStatus from,
        MonitorStatus to,
        String message,
        Instant changedAt) {

    /** True when the monitor went down; false when it came back up. */
    public boolean wentDown() {
        return to == MonitorStatus.DOWN;
    }
}

// Copyright (c) 2026 Sanad Hamad. All rights reserved. See LICENSE.
