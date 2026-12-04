package io.github.sanadhamadd.uptimemonitor.notify;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Notifications are sent in the background, so a slow webhook never holds up
 * a check. One thread sends them all, so they arrive in the order the changes
 * happened.
 */
@Configuration
public class NotificationConfig {

    @Bean(destroyMethod = "shutdown")
    public ExecutorService notificationExecutor() {
        return Executors.newSingleThreadExecutor(task -> {
            Thread thread = new Thread(task, "notifications");
            thread.setDaemon(true);
            return thread;
        });
    }
}

// Copyright (c) 2026 Sanad Hamad. All rights reserved. See LICENSE.
