package io.github.sanadhamadd.uptimemonitor.monitor;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.net.URI;
import java.net.URISyntaxException;
import java.time.Instant;

/**
 * A URL that the application watches.
 *
 * The fields are private and there are no setters: the only way to change a
 * monitor is through {@link #update}, which applies the same rules as the
 * constructor, so a monitor can never hold invalid values.
 *
 * The expected keyword is optional. When it is set, the monitored page must
 * contain that text to count as up. The alert contact is optional too: who
 * should hear when the monitor goes down, such as a person or a team address.
 *
 * The status says whether the URL was up at the most recent check. Checks
 * change it, through {@link MonitorService#recordStatus}; a new URL starts it
 * again from UNKNOWN, because the old status was about a different address.
 */
@Entity
@Table(name = "monitors")
public class Monitor {

    public static final int MIN_INTERVAL_SECONDS = 10;
    public static final int MAX_INTERVAL_SECONDS = 86_400;   // one day
    public static final int MAX_NAME_LENGTH = 100;
    public static final int MAX_URL_LENGTH = 2000;
    public static final int MAX_KEYWORD_LENGTH = 200;
    public static final int MAX_CONTACT_LENGTH = 200;

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @Column(nullable = false, length = MAX_NAME_LENGTH)
    private String name;
    @Column(nullable = false, length = MAX_URL_LENGTH)
    private String url;
    private int intervalSeconds;
    @Column(length = MAX_KEYWORD_LENGTH)
    private String expectedKeyword;
    @Column(length = MAX_CONTACT_LENGTH)
    private String alertContact;
    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 10)
    private MonitorStatus status = MonitorStatus.UNKNOWN;
    private Instant statusChangedAt;

    /** Required by JPA. Application code uses the public constructor. */
    protected Monitor() {
    }

    /** Creates a monitor without an expected keyword. */
    public Monitor(String name, String url, int intervalSeconds) {
        this(name, url, intervalSeconds, null);
    }

    /** Creates a monitor without an alert contact. */
    public Monitor(String name, String url, int intervalSeconds, String expectedKeyword) {
        this(name, url, intervalSeconds, expectedKeyword, null);
    }

    public Monitor(String name, String url, int intervalSeconds, String expectedKeyword, String alertContact) {
        update(name, url, intervalSeconds, expectedKeyword, alertContact);
    }

    public void update(String name, String url, int intervalSeconds, String expectedKeyword,
                       String alertContact) {
        if (name == null || name.isBlank()) {
            throw new InvalidMonitorException("The monitor name must not be blank");
        }
        name = name.strip();
        if (name.length() > MAX_NAME_LENGTH) {
            throw new InvalidMonitorException("The monitor name must be at most " + MAX_NAME_LENGTH + " characters");
        }
        if (url == null || !(startsWithIgnoringCase(url, "http://") || startsWithIgnoringCase(url, "https://"))) {
            throw new InvalidMonitorException("The monitor URL must start with http:// or https://");
        }
        if (url.length() > MAX_URL_LENGTH) {
            throw new InvalidMonitorException("The monitor URL must be at most " + MAX_URL_LENGTH + " characters");
        }
        if (!isCallable(url)) {
            throw new InvalidMonitorException("The monitor URL is not a valid web address");
        }
        if (expectedKeyword != null && expectedKeyword.length() > MAX_KEYWORD_LENGTH) {
            throw new InvalidMonitorException(
                    "The expected keyword must be at most " + MAX_KEYWORD_LENGTH + " characters");
        }
        if (alertContact != null && alertContact.length() > MAX_CONTACT_LENGTH) {
            throw new InvalidMonitorException(
                    "The alert contact must be at most " + MAX_CONTACT_LENGTH + " characters");
        }
        if (intervalSeconds < MIN_INTERVAL_SECONDS || intervalSeconds > MAX_INTERVAL_SECONDS) {
            throw new InvalidMonitorException("The check interval must be between "
                    + MIN_INTERVAL_SECONDS + " and " + MAX_INTERVAL_SECONDS + " seconds");
        }
        boolean newUrl = this.url != null && !this.url.equals(url);
        this.name = name;
        this.url = url;
        if (newUrl) {
            this.status = MonitorStatus.UNKNOWN;
            this.statusChangedAt = null;
        }
        this.intervalSeconds = intervalSeconds;
        // A blank keyword means the same as no keyword.
        this.expectedKeyword = blankToNull(expectedKeyword);
        this.alertContact = blankToNull(alertContact);
    }

    private static String blankToNull(String value) {
        return (value == null || value.isBlank()) ? null : value.strip();
    }

    private static boolean startsWithIgnoringCase(String text, String prefix) {
        return text.regionMatches(true, 0, prefix, 0, prefix.length());
    }

    /** True when the URL can be parsed and names a host, so an HTTP call to it is possible. */
    private static boolean isCallable(String url) {
        try {
            URI uri = new URI(url);
            return uri.getHost() != null && uri.getPort() <= 65535;
        } catch (URISyntaxException exception) {
            return false;
        }
    }

    public Long getId() {
        return id;
    }

    public String getName() {
        return name;
    }

    public String getUrl() {
        return url;
    }

    public int getIntervalSeconds() {
        return intervalSeconds;
    }

    /** Returns the text the page must contain, or null when there is none. */
    public String getExpectedKeyword() {
        return expectedKeyword;
    }

    /** Returns who should hear when the monitor goes down, or null when nobody is named. */
    public String getAlertContact() {
        return alertContact;
    }

    public MonitorStatus getStatus() {
        return status;
    }

    /** Returns when the status last changed, or null when the monitor has not been checked. */
    public Instant getStatusChangedAt() {
        return statusChangedAt;
    }

    @Override
    public String toString() {
        return String.format("Monitor[id=%d, name='%s', url='%s', intervalSeconds=%d, status=%s]",
                id, name, url, intervalSeconds, status);
    }
}

// Copyright (c) 2026 Sanad Hamad. All rights reserved. See LICENSE.
