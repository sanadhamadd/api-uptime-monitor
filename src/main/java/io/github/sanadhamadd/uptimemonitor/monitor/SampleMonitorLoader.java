package io.github.sanadhamadd.uptimemonitor.monitor;

import io.github.sanadhamadd.uptimemonitor.UptimeProperties;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.annotation.Order;
import org.springframework.core.env.Environment;
import org.springframework.stereotype.Component;

import java.util.List;

/**
 * Adds sample monitors when the application starts with an empty database.
 *
 * Every sample watches a real part of this application, so it can be tried
 * straight away, without an internet connection: its /hello endpoint, its REST
 * API and its three pages. One sample watches a page that does not exist, so
 * there is always one monitor that is down and shows what an alert looks like.
 */
@Component
@Order(1)
public class SampleMonitorLoader implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(SampleMonitorLoader.class);

    private final MonitorRepository monitorRepository;
    private final Environment environment;
    private final UptimeProperties properties;

    public SampleMonitorLoader(MonitorRepository monitorRepository, Environment environment,
                               UptimeProperties properties) {
        this.monitorRepository = monitorRepository;
        this.environment = environment;
        this.properties = properties;
    }

    @Override
    public void run(ApplicationArguments arguments) {
        if (monitorRepository.count() > 0) {
            return;
        }
        // "local.server.port" is the port the server really started on.
        String port = environment.getProperty("local.server.port",
                environment.getProperty("server.port", "8080"));
        monitorRepository.saveAll(samples("http://localhost:" + port));
        if (!properties.allowPrivateTargets()) {
            log.warn("The sample monitors check localhost, which is blocked without the dev profile, "
                    + "so they will report 'blocked target'. To see them work, start the application with "
                    + "./mvnw spring-boot:run, or add --spring.profiles.active=dev.");
        }
    }

    /** The samples, in the order they get their ids: the first is monitor 1. */
    public static List<Monitor> samples(String base) {
        return List.of(
                new Monitor("This application", base + "/hello", 60, "Hello"),
                new Monitor("Monitors API", base + "/api/monitors", 15, null, "Backend team"),
                new Monitor("Status page", base + "/", 20, "Status"),
                new Monitor("Control room page", base + "/dashboard", 30, "Uptime Control Room"),
                new Monitor("Live monitor page", base + "/live", 30, "Live monitor"),
                new Monitor("Missing page (fails on purpose)", base + "/no-such-page", 20, null, "Backend team"));
    }
}

// Copyright (c) 2026 Sanad Hamad. All rights reserved. See LICENSE.
