package io.github.sanadhamadd.uptimemonitor.check;

import io.github.sanadhamadd.uptimemonitor.monitor.Monitor;
import org.junit.jupiter.api.Test;

import java.time.Instant;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Tests when a monitor is due for its next automatic check. */
class CheckSchedulerTest {

    private final Monitor monitor = new Monitor("Example", "https://example.com", 60);
    private final Instant now = Instant.parse("2026-11-29T12:00:00Z");

    @Test
    void aMonitorThatWasNeverCheckedIsDue() {
        assertTrue(CheckScheduler.isDue(monitor, Optional.empty(), now));
    }

    @Test
    void aMonitorIsNotDueBeforeItsIntervalHasPassed() {
        assertFalse(CheckScheduler.isDue(monitor, Optional.of(now.minusSeconds(59)), now));
    }

    @Test
    void aMonitorIsDueOnceItsIntervalHasPassed() {
        assertTrue(CheckScheduler.isDue(monitor, Optional.of(now.minusSeconds(60)), now));
        assertTrue(CheckScheduler.isDue(monitor, Optional.of(now.minusSeconds(3600)), now));
    }
}

// Copyright (c) 2026 Sanad Hamad. All rights reserved. See LICENSE.
