package io.github.sanadhamadd.uptimemonitor.notify;

import io.github.sanadhamadd.uptimemonitor.monitor.MonitorStatus;
import io.github.sanadhamadd.uptimemonitor.monitor.StatusChange;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;

import java.time.Instant;

import static org.junit.jupiter.api.Assertions.assertTrue;

/** Tests what the log notifier writes. The extension captures the log output. */
@ExtendWith(OutputCaptureExtension.class)
class LogNotifierTest {

    private final LogNotifier notifier = new LogNotifier();

    @Test
    void writesAWarningWhenAMonitorGoesDown(CapturedOutput output) {
        notifier.notify(change(MonitorStatus.UP, MonitorStatus.DOWN, "Expected a 2xx status but got 503"));

        assertTrue(output.getOut().contains("WARN"));
        assertTrue(output.getOut().contains("Monitor 3 'Shop' is DOWN: Expected a 2xx status but got 503"));
    }

    @Test
    void writesANoteWhenAMonitorComesBackUp(CapturedOutput output) {
        notifier.notify(change(MonitorStatus.DOWN, MonitorStatus.UP, "Answered with status 200"));

        assertTrue(output.getOut().contains("Monitor 3 'Shop' is back UP: Answered with status 200"));
    }

    private static StatusChange change(MonitorStatus from, MonitorStatus to, String message) {
        return new StatusChange(3L, "Shop", "https://shop.example", null, from, to, message, Instant.now());
    }

    @Test
    void namesTheAlertContactWhenThereIsOne(CapturedOutput output) {
        notifier.notify(new StatusChange(3L, "Shop", "https://shop.example", "ops@shop.example",
                MonitorStatus.UP, MonitorStatus.DOWN, "Expected a 2xx status but got 503", Instant.now()));

        assertTrue(output.getOut().contains("is DOWN: Expected a 2xx status but got 503 (alert for ops@shop.example)"));
    }
}

// Copyright (c) 2026 Sanad Hamad. All rights reserved. See LICENSE.
