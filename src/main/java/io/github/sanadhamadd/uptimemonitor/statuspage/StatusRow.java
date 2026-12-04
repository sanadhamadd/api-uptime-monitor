package io.github.sanadhamadd.uptimemonitor.statuspage;

/**
 * One line of the status page, with every value already turned into the text
 * the page shows. The status is the colour to use (UP, DOWN or UNKNOWN) and
 * the status label is the words to show for it.
 */
public record StatusRow(
        String name,
        String status,
        String statusLabel,
        String uptime,
        String responseTime,
        String lastChecked,
        int intervalSeconds) {
}

// Copyright (c) 2026 Sanad Hamad. All rights reserved. See LICENSE.
