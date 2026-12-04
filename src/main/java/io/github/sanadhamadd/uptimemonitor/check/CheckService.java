package io.github.sanadhamadd.uptimemonitor.check;

import io.github.sanadhamadd.uptimemonitor.UptimeProperties;
import io.github.sanadhamadd.uptimemonitor.monitor.Monitor;
import io.github.sanadhamadd.uptimemonitor.monitor.MonitorService;
import io.github.sanadhamadd.uptimemonitor.monitor.MonitorUrlChanged;
import io.github.sanadhamadd.uptimemonitor.monitor.StatusChange;
import io.github.sanadhamadd.uptimemonitor.notify.Notifier;
import io.github.sanadhamadd.uptimemonitor.security.UnsafeUrlException;
import io.github.sanadhamadd.uptimemonitor.security.UrlGuard;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.event.EventListener;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Limit;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;

import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.RejectedExecutionException;

/**
 * Checks monitors by calling their URLs over HTTP, keeps every result, and
 * tells the notifiers when a monitor goes down or comes back up.
 */
@Service
public class CheckService {

    private static final Logger log = LoggerFactory.getLogger(CheckService.class);

    private final MonitorService monitorService;
    private final RestClient restClient;
    private final UrlGuard urlGuard;
    private final CheckLimits limits;
    private final CheckRecordRepository checkRecordRepository;
    private final List<Notifier> notifiers;
    private final int historySize;
    private final ExecutorService notificationExecutor;

    /**
     * The RestClient comes from {@link CheckClientConfig}: it only connects to
     * addresses the URL guard allows, does not follow redirects, and has the
     * time limits from application.properties.
     */
    public CheckService(MonitorService monitorService, RestClient checkRestClient,
                        UrlGuard urlGuard, UptimeProperties properties,
                        CheckRecordRepository checkRecordRepository, List<Notifier> notifiers,
                        @Value("${uptime.history-size:1000}") int historySize,
                        @Qualifier("notificationExecutor") ExecutorService notificationExecutor) {
        if (historySize < 1) {
            throw new IllegalArgumentException("uptime.history-size must be at least 1");
        }
        this.monitorService = monitorService;
        this.restClient = checkRestClient;
        this.urlGuard = urlGuard;
        this.limits = CheckLimits.from(properties);
        this.checkRecordRepository = checkRecordRepository;
        this.notifiers = notifiers;
        this.historySize = historySize;
        this.notificationExecutor = notificationExecutor;
    }

    /**
     * Checks the monitor with this id once, stores the outcome and returns it.
     *
     * Calling the URL can take up to the request deadline. Meanwhile the monitor
     * may be deleted, or given a new URL, so it is read again before the result
     * is kept: a result that belongs to an old URL is returned but not stored.
     */
    public CheckResult check(Long monitorId) {
        Monitor monitor = monitorService.findById(monitorId);
        CheckResult result = run(monitor);

        Monitor current = monitorService.findById(monitorId);   // 404 if it was deleted meanwhile
        if (!current.getUrl().equals(monitor.getUrl())) {
            log.debug("Monitor {} got a new URL during its check; the old URL's result is not kept", monitorId);
            return result;
        }
        try {
            checkRecordRepository.save(new CheckRecord(current, result));
        } catch (DataIntegrityViolationException exception) {
            // Deleted in the moment between reading it and saving: that becomes a 404.
            // Any other database error is a real problem and is passed on.
            monitorService.findById(monitorId);
            throw exception;
        }
        keepOnlyTheNewestChecks(monitorId);
        monitorService.recordStatus(current, result.isUp(), result.getMessage(), result.getCheckedAt())
                .ifPresent(this::tellNotifiers);
        return result;
    }

    /** Hands a status change to the background thread, so the check does not wait for it. */
    private void tellNotifiers(StatusChange change) {
        try {
            notificationExecutor.execute(() -> sendToEveryNotifier(change));
        } catch (RejectedExecutionException exception) {
            // Only happens while the application is shutting down.
            log.warn("Could not send the change of monitor {}: the application is stopping", change.monitorId());
        }
    }

    /**
     * Passes a status change to every notifier. Each one is called through the
     * Notifier interface, so this method does not know or care how it sends the
     * news. A notifier that fails must not stop the others.
     */
    private void sendToEveryNotifier(StatusChange change) {
        for (Notifier notifier : notifiers) {
            try {
                notifier.notify(change);
            } catch (RuntimeException exception) {
                log.warn("{} could not send the change of monitor {}",
                        notifier.getClass().getSimpleName(), change.monitorId(), exception);
            }
        }
    }

    /** A monitor with a new URL starts a new history: the old checks were of another address. */
    @EventListener
    public void forgetOldChecks(MonitorUrlChanged event) {
        checkRecordRepository.deleteByMonitorId(event.monitorId());
    }

    /** The newest stored checks of a monitor, newest first. */
    public List<CheckRecord> history(Long monitorId, int limit) {
        monitorService.findById(monitorId);
        return checkRecordRepository.findByMonitorIdOrderByCheckedAtDescIdDesc(monitorId, Limit.of(limit));
    }

    /** The uptime figures of a monitor, from its stored checks. The database does the counting. */
    public UptimeSummary uptime(Long monitorId) {
        monitorService.findById(monitorId);
        return UptimeSummary.of(monitorId, checkRecordRepository.totalsFor(monitorId),
                checkRecordRepository.findFirstByMonitorIdOrderByCheckedAtDescIdDesc(monitorId).orElse(null));
    }

    /**
     * Deletes the oldest checks of a monitor once it has more than the history
     * size, so the database does not grow for as long as the application runs.
     */
    private void keepOnlyTheNewestChecks(Long monitorId) {
        List<Long> firstIdTooMany = checkRecordRepository.findIdsNewestFirst(monitorId, PageRequest.of(historySize, 1));
        if (!firstIdTooMany.isEmpty()) {
            checkRecordRepository.deleteOldest(monitorId, firstIdTooMany.get(0));
        }
    }

    private CheckResult run(Monitor monitor) {
        try {
            // The rules may have changed since the monitor was saved. The
            // address itself is checked when the client connects.
            urlGuard.checkShape(monitor.getUrl());
        } catch (UnsafeUrlException exception) {
            return CheckResult.noResponse(0, "No response: blocked target");
        }
        return checkFor(monitor).run(monitor.getUrl());
    }

    /**
     * Picks the kind of check that fits the monitor. The caller only sees a
     * HealthCheck and does not need to know which kind it received.
     */
    private HealthCheck checkFor(Monitor monitor) {
        if (monitor.getExpectedKeyword() != null) {
            return new KeywordCheck(restClient, limits, monitor.getExpectedKeyword());
        }
        return new StatusCodeCheck(restClient, limits);
    }
}

// Copyright (c) 2026 Sanad Hamad. All rights reserved. See LICENSE.
