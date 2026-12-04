package io.github.sanadhamadd.uptimemonitor.monitor;

import io.github.sanadhamadd.uptimemonitor.UptimeProperties;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.mock.env.MockEnvironment;
import org.springframework.util.unit.DataSize;

import java.lang.reflect.Proxy;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Tests what the loader saves and what it tells the person starting the application. */
@ExtendWith(OutputCaptureExtension.class)
class SampleMonitorLoaderTest {

    private final List<Object> saved = new ArrayList<>();

    /** An empty repository that remembers what is saved. */
    private MonitorRepository emptyRepository() {
        return (MonitorRepository) Proxy.newProxyInstance(
                MonitorRepository.class.getClassLoader(), new Class<?>[] {MonitorRepository.class},
                (proxy, method, args) -> switch (method.getName()) {
                    case "count" -> 0L;
                    case "saveAll" -> {
                        ((Iterable<?>) args[0]).forEach(saved::add);
                        yield args[0];
                    }
                    default -> throw new UnsupportedOperationException(method.getName());
                });
    }

    private static UptimeProperties properties(boolean allowPrivateTargets) {
        return new UptimeProperties(allowPrivateTargets, null, DataSize.ofMegabytes(1),
                Duration.ofSeconds(5), Duration.ofSeconds(5), Duration.ofSeconds(10), 1000);
    }

    @Test
    void explainsWhyTheSamplesAreBlockedWithoutTheDevProfile(CapturedOutput output) {
        new SampleMonitorLoader(emptyRepository(), new MockEnvironment(), properties(false)).run(null);

        assertEquals(6, saved.size());
        assertTrue(output.getOut().contains("start the application with ./mvnw spring-boot:run"));
    }

    @Test
    void saysNothingWhenTheSamplesCanWork(CapturedOutput output) {
        new SampleMonitorLoader(emptyRepository(), new MockEnvironment(), properties(true)).run(null);

        assertEquals(6, saved.size());
        assertFalse(output.getOut().contains("blocked without the dev profile"));
    }
}

// Copyright (c) 2026 Sanad Hamad. All rights reserved. See LICENSE.
