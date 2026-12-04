package io.github.sanadhamadd.uptimemonitor;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;
import org.springframework.util.unit.DataSize;

import java.time.Duration;

/**
 * The application's own settings, read from the "uptime.*" properties.
 *
 * @param allowPrivateTargets when true, monitors may call loopback, private and
 *                            other internal addresses on any port. Meant for a
 *                            local demo only; off by default
 * @param apiKey              when set, every /api request must send this value
 *                            in the X-API-Key header
 * @param maxBodySize         the most a check reads of a response body
 * @param connectTimeout      how long a check waits for a connection
 * @param readTimeout         how long a check waits for each read
 * @param requestDeadline     how long a whole check may take, from connecting
 *                            to reading the last byte
 * @param historySize         how many of each monitor's most recent checks are
 *                            kept; older ones are deleted
 */
@ConfigurationProperties("uptime")
public record UptimeProperties(
        @DefaultValue("false") boolean allowPrivateTargets,
        String apiKey,
        @DefaultValue("1MB") DataSize maxBodySize,
        @DefaultValue("5s") Duration connectTimeout,
        @DefaultValue("5s") Duration readTimeout,
        @DefaultValue("10s") Duration requestDeadline,
        @DefaultValue("1000") int historySize) {

    public UptimeProperties {
        if (historySize < 1) {
            throw new IllegalArgumentException("uptime.history-size must be at least 1");
        }
    }

    /** True when an API key is configured, so /api requests must send it. */
    public boolean hasApiKey() {
        return apiKey != null && !apiKey.isBlank();
    }

    /** Leaves the API key out, so the settings can be logged safely. */
    @Override
    public String toString() {
        return String.format(
                "UptimeProperties[allowPrivateTargets=%b, apiKey=%s, maxBodySize=%s, connectTimeout=%s, "
                        + "readTimeout=%s, requestDeadline=%s, historySize=%d]",
                allowPrivateTargets, hasApiKey() ? "(set)" : "(not set)", maxBodySize,
                connectTimeout, readTimeout, requestDeadline, historySize);
    }
}

// Copyright (c) 2026 Sanad Hamad. All rights reserved. See LICENSE.
