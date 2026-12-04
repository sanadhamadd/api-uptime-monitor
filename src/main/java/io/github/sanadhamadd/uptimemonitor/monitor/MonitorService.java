package io.github.sanadhamadd.uptimemonitor.monitor;

import io.github.sanadhamadd.uptimemonitor.security.UnsafeUrlException;
import io.github.sanadhamadd.uptimemonitor.security.UrlGuard;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

/** The operations the application offers on monitors. */
@Service
public class MonitorService {

    private final MonitorRepository monitorRepository;
    private final UrlGuard urlGuard;
    private final ApplicationEventPublisher events;

    public MonitorService(MonitorRepository monitorRepository, UrlGuard urlGuard, ApplicationEventPublisher events) {
        this.monitorRepository = monitorRepository;
        this.urlGuard = urlGuard;
        this.events = events;
    }

    public List<Monitor> findAll() {
        return monitorRepository.findAll(Sort.by("id"));
    }

    public Monitor findById(Long id) {
        return monitorRepository.findById(id)
                .orElseThrow(() -> new MonitorNotFoundException(id));
    }

    public Monitor create(String name, String url, int intervalSeconds, String expectedKeyword,
                          String alertContact) {
        checkUrl(url);
        return monitorRepository.save(new Monitor(name, url, intervalSeconds, expectedKeyword, alertContact));
    }

    public Monitor update(Long id, String name, String url, int intervalSeconds, String expectedKeyword,
                          String alertContact) {
        Monitor monitor = findById(id);
        checkUrl(url);
        String oldUrl = monitor.getUrl();
        monitor.update(name, url, intervalSeconds, expectedKeyword, alertContact);
        Monitor saved = monitorRepository.save(monitor);
        if (!oldUrl.equals(saved.getUrl())) {
            events.publishEvent(new MonitorUrlChanged(id));
        }
        return saved;
    }

    public void delete(Long id) {
        monitorRepository.delete(findById(id));
    }

    /**
     * Stores the outcome of a check as the monitor's status. Returns the change
     * when it is worth reporting: the monitor went down, or came back up. The
     * first check of a new monitor is only reported when it finds the URL down.
     */
    public Optional<StatusChange> recordStatus(Monitor monitor, boolean up, String message, Instant checkedAt) {
        MonitorStatus after = MonitorStatus.of(up);
        // The status is read from the database, not from the monitor object, which
        // may be out of date when another check of the same monitor ran meanwhile.
        for (int attempt = 0; attempt < 3; attempt++) {
            Optional<MonitorStatus> current = monitorRepository.findStatusById(monitor.getId());
            if (current.isEmpty() || current.get() == after) {
                return Optional.empty();
            }
            MonitorStatus before = current.get();
            if (monitorRepository.changeStatus(monitor.getId(), before, after, checkedAt) == 1) {
                if (before == MonitorStatus.UNKNOWN && after == MonitorStatus.UP) {
                    return Optional.empty();
                }
                return Optional.of(new StatusChange(monitor.getId(), monitor.getName(), monitor.getUrl(),
                        monitor.getAlertContact(), before, after, message, checkedAt));
            }
            // Another check changed the status between the read and the update: read it again.
        }
        return Optional.empty();
    }

    /** Refuses a URL that a check must not call, such as one on a private network. */
    private void checkUrl(String url) {
        try {
            urlGuard.checkUrl(url);
        } catch (UnsafeUrlException exception) {
            throw new InvalidMonitorException(exception.getMessage());
        }
    }
}

// Copyright (c) 2026 Sanad Hamad. All rights reserved. See LICENSE.
