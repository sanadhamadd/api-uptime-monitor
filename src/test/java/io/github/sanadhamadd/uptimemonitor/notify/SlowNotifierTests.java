package io.github.sanadhamadd.uptimemonitor.notify;

import io.github.sanadhamadd.uptimemonitor.check.CheckService;
import io.github.sanadhamadd.uptimemonitor.monitor.Monitor;
import io.github.sanadhamadd.uptimemonitor.monitor.MonitorRepository;
import io.github.sanadhamadd.uptimemonitor.monitor.StatusChange;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.Bean;

import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

import static org.junit.jupiter.api.Assertions.assertTrue;

/** A notifier that takes its time must not hold up the check that caused the change. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = "uptime.allow-private-targets=true")
class SlowNotifierTests {

    static class SlowNotifier implements Notifier {
        final CountDownLatch finished = new CountDownLatch(1);

        @Override
        public void notify(StatusChange change) {
            try {
                Thread.sleep(3000);
            } catch (InterruptedException exception) {
                Thread.currentThread().interrupt();
            }
            finished.countDown();
        }
    }

    @TestConfiguration
    static class Config {
        @Bean
        SlowNotifier slowNotifier() {
            return new SlowNotifier();
        }
    }

    @LocalServerPort
    private int port;

    @Autowired
    private MonitorRepository monitorRepository;

    @Autowired
    private CheckService checkService;

    @Autowired
    private SlowNotifier slowNotifier;

    @Test
    void theCheckReturnsBeforeASlowNotifierHasFinished() throws InterruptedException {
        Monitor monitor = monitorRepository.save(new Monitor("Down", "http://localhost:" + port + "/no-such-page", 60));

        long started = System.nanoTime();
        checkService.check(monitor.getId());
        long tookMillis = (System.nanoTime() - started) / 1_000_000;

        assertTrue(tookMillis < 2000, "the check took " + tookMillis + " ms");
        assertTrue(slowNotifier.finished.await(10, TimeUnit.SECONDS), "the notifier was still told");
    }
}

// Copyright (c) 2026 Sanad Hamad. All rights reserved. See LICENSE.
