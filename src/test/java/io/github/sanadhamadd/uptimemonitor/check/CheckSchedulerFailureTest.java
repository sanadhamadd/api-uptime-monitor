package io.github.sanadhamadd.uptimemonitor.check;

import io.github.sanadhamadd.uptimemonitor.UptimeProperties;
import io.github.sanadhamadd.uptimemonitor.monitor.Monitor;
import io.github.sanadhamadd.uptimemonitor.monitor.MonitorNotFoundException;
import io.github.sanadhamadd.uptimemonitor.monitor.MonitorService;
import org.junit.jupiter.api.Test;
import org.springframework.util.unit.DataSize;

import java.lang.reflect.Proxy;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;

/**
 * When checking one monitor fails, the scheduler must still check the others.
 * Small hand-written stand-ins replace the services, so no Spring context or
 * network is needed.
 */
class CheckSchedulerFailureTest {

    /** A monitor with a fixed id; real ids are given by the database. */
    private static Monitor monitor(long id, String name) {
        return new Monitor(name, "https://" + name + ".example", 60) {
            @Override
            public Long getId() {
                return id;
            }
        };
    }

    private static final List<Monitor> MONITORS = List.of(
            monitor(1, "crashes"), monitor(2, "deleted"), monitor(3, "works"));

    /** Lists the three monitors above. */
    private static class ThreeMonitors extends MonitorService {
        ThreeMonitors() {
            super(null, null, null);
        }

        @Override
        public List<Monitor> findAll() {
            return MONITORS;
        }
    }

    /** Fails for monitor 1, finds monitor 2 deleted, and checks monitor 3. */
    private static class FailingChecks extends CheckService {
        final List<Long> asked = new ArrayList<>();

        FailingChecks() {
            super(null, null, null,
                    new UptimeProperties(false, null, DataSize.ofKilobytes(1), Duration.ofSeconds(1),
                            Duration.ofSeconds(1), Duration.ofSeconds(1)),
                    null, List.of(), 1000, null);
        }

        @Override
        public CheckResult check(Long monitorId) {
            asked.add(monitorId);
            if (monitorId == 1) {
                throw new IllegalStateException("something broke");
            }
            if (monitorId == 2) {
                throw new MonitorNotFoundException(monitorId);
            }
            return CheckResult.up(200, 5, "Answered with status 200");
        }
    }

    /** A history in which no monitor has been checked yet, so every one is due. */
    private static CheckRecordRepository emptyHistory() {
        return (CheckRecordRepository) Proxy.newProxyInstance(
                CheckRecordRepository.class.getClassLoader(), new Class<?>[] {CheckRecordRepository.class},
                (proxy, method, args) -> {
                    if (method.getName().startsWith("findFirstByMonitorId")) {
                        return Optional.empty();
                    }
                    throw new UnsupportedOperationException(method.getName());
                });
    }

    @Test
    void aFailingMonitorDoesNotStopTheOthersFromBeingChecked() {
        FailingChecks checks = new FailingChecks();
        CheckScheduler scheduler = new CheckScheduler(new ThreeMonitors(), checks, emptyHistory());

        int checked = scheduler.checkDueMonitors();

        assertEquals(List.of(1L, 2L, 3L), checks.asked);
        assertEquals(1, checked);
    }
}

// Copyright (c) 2026 Sanad Hamad. All rights reserved. See LICENSE.
