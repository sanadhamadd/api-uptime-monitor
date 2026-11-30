package io.github.sanadhamadd.uptimemonitor.monitor;

import java.time.Instant;

/** The JSON the API returns for a monitor. */
public record MonitorResponse(Long id, String name, String url, int intervalSeconds, String expectedKeyword,
                              String alertContact, MonitorStatus status, Instant statusChangedAt) {

    public static MonitorResponse from(Monitor monitor) {
        return new MonitorResponse(
                monitor.getId(), monitor.getName(), monitor.getUrl(),
                monitor.getIntervalSeconds(), monitor.getExpectedKeyword(), monitor.getAlertContact(),
                monitor.getStatus(), monitor.getStatusChangedAt());
    }
}

// Copyright (c) 2026 Sanad Hamad. All rights reserved. See LICENSE.
