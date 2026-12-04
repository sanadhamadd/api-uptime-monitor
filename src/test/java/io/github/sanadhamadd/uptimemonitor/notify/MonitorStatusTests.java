package io.github.sanadhamadd.uptimemonitor.notify;

import io.github.sanadhamadd.uptimemonitor.check.CheckService;
import io.github.sanadhamadd.uptimemonitor.monitor.Monitor;
import io.github.sanadhamadd.uptimemonitor.monitor.MonitorRepository;
import io.github.sanadhamadd.uptimemonitor.monitor.MonitorService;
import io.github.sanadhamadd.uptimemonitor.monitor.MonitorStatus;
import io.github.sanadhamadd.uptimemonitor.monitor.StatusChange;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.Bean;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Tests that checks keep each monitor's status and report when it changes.
 * Two extra notifiers are added: one that records what it is told, and one
 * that always fails, to show that a failing notifier does not stop the others.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = "uptime.allow-private-targets=true")
class MonitorStatusTests {

    @TestConfiguration
    static class TestNotifiers {

        @Bean
        FailingNotifier failingNotifier() {
            return new FailingNotifier();
        }

        @Bean
        RecordingNotifier recordingNotifier() {
            return new RecordingNotifier();
        }
    }

    static class FailingNotifier implements Notifier {
        @Override
        public void notify(StatusChange change) {
            throw new IllegalStateException("This notifier always fails");
        }
    }

    static class RecordingNotifier implements Notifier {
        final List<StatusChange> changes = Collections.synchronizedList(new ArrayList<>());

        @Override
        public void notify(StatusChange change) {
            changes.add(change);
        }
    }

    @LocalServerPort
    private int port;

    @Autowired
    private MonitorRepository monitorRepository;

    @Autowired
    private MonitorService monitorService;

    @Autowired
    private CheckService checkService;

    @Autowired
    private RecordingNotifier recorder;

    @Autowired
    @Qualifier("notificationExecutor")
    private ExecutorService notificationExecutor;

    @BeforeEach
    void startEmpty() {
        monitorRepository.deleteAll();
        changes();      // let notifications from an earlier test finish first
        recorder.changes.clear();
    }

    @Test
    void aNewMonitorIsUnknownUntilItIsChecked() {
        Monitor monitor = save("/hello");

        assertEquals(MonitorStatus.UNKNOWN, monitor.getStatus());
    }

    @Test
    void aFirstCheckThatIsUpSetsTheStatusWithoutANotification() {
        Monitor monitor = save("/hello");

        checkService.check(monitor.getId());

        assertEquals(MonitorStatus.UP, statusOf(monitor));
        assertTrue(changes().isEmpty());
    }

    @Test
    void aFirstCheckThatIsDownIsReported() {
        Monitor monitor = save("/no-such-page");

        checkService.check(monitor.getId());

        assertEquals(MonitorStatus.DOWN, statusOf(monitor));
        assertEquals(1, changes().size());
        assertEquals(MonitorStatus.UNKNOWN, changes().get(0).from());
    }

    @Test
    void goingDownAndComingBackUpAreEachReportedOnce() {
        Monitor monitor = save("/hello");
        checkService.check(monitor.getId());

        expectKeyword(monitor, "Goodbye");
        checkService.check(monitor.getId());
        checkService.check(monitor.getId());

        expectKeyword(monitor, null);
        checkService.check(monitor.getId());
        checkService.check(monitor.getId());

        assertEquals(2, changes().size());
        StatusChange down = changes().get(0);
        StatusChange up = changes().get(1);
        assertTrue(down.wentDown());
        assertEquals(MonitorStatus.UP, down.from());
        assertEquals("The page does not contain 'Goodbye'", down.message());
        assertEquals(MonitorStatus.DOWN, up.from());
        assertEquals(MonitorStatus.UP, up.to());
        assertEquals(MonitorStatus.UP, statusOf(monitor));
    }

    @Test
    void theChangeNamesWhoToAlert() {
        Monitor monitor = monitorRepository.save(new Monitor("Shop", "http://localhost:" + port + "/no-such-page",
                60, null, "ops@shop.example"));

        checkService.check(monitor.getId());

        assertEquals("ops@shop.example", changes().get(0).alertContact());
    }

    @Test
    void manyChecksFinishingTogetherReportAChangeOnlyOnce() throws Exception {
        Monitor monitor = save("/hello");
        checkService.check(monitor.getId());
        expectKeyword(monitor, "Goodbye");

        ExecutorService pool = Executors.newFixedThreadPool(8);
        try {
            List<Future<?>> checks = new ArrayList<>();
            for (int i = 0; i < 8; i++) {
                checks.add(pool.submit(() -> checkService.check(monitor.getId())));
            }
            for (Future<?> check : checks) {
                check.get(30, TimeUnit.SECONDS);
            }
        } finally {
            pool.shutdownNow();
        }

        assertEquals(1, changes().size());
        assertEquals(MonitorStatus.UP, changes().get(0).from());
        assertEquals(MonitorStatus.DOWN, statusOf(monitor));
    }

    @Test
    void theStatusAndTheTimeItChangedAreShownInTheApi() {
        Monitor monitor = save("/no-such-page");
        checkService.check(monitor.getId());

        Monitor stored = monitorService.findById(monitor.getId());

        assertEquals(MonitorStatus.DOWN, stored.getStatus());
        assertTrue(stored.getStatusChangedAt() != null);
    }

    private Monitor save(String path) {
        return monitorRepository.save(new Monitor("Test", "http://localhost:" + port + path, 60));
    }

    /** Flips the monitor between up and down by changing the word its page must contain. */
    private void expectKeyword(Monitor monitor, String keyword) {
        monitorService.update(monitor.getId(), "Test", "http://localhost:" + port + "/hello", 60, keyword, null);
    }

    /**
     * The changes the notifier has received. Notifications are sent on a
     * background thread, one at a time, so waiting for an empty task to run
     * means every earlier notification has been sent.
     */
    private List<StatusChange> changes() {
        try {
            notificationExecutor.submit(() -> { }).get(10, TimeUnit.SECONDS);
        } catch (Exception exception) {
            throw new IllegalStateException("The notification thread did not finish", exception);
        }
        return recorder.changes;
    }

    private MonitorStatus statusOf(Monitor monitor) {
        return monitorService.findById(monitor.getId()).getStatus();
    }
}

// Copyright (c) 2026 Sanad Hamad. All rights reserved. See LICENSE.
