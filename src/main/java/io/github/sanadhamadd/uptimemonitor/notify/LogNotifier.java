package io.github.sanadhamadd.uptimemonitor.notify;

import io.github.sanadhamadd.uptimemonitor.monitor.StatusChange;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

/** Writes every status change to the application log. Always active. */
@Component
public class LogNotifier implements Notifier {

    private static final Logger log = LoggerFactory.getLogger(LogNotifier.class);

    @Override
    public void notify(StatusChange change) {
        String alerting = change.alertContact() == null ? "" : " (alert for " + change.alertContact() + ")";
        if (change.wentDown()) {
            log.warn("Monitor {} '{}' is DOWN: {}{}", change.monitorId(), change.monitorName(),
                    change.message(), alerting);
        } else {
            log.info("Monitor {} '{}' is back UP: {}{}", change.monitorId(), change.monitorName(),
                    change.message(), alerting);
        }
    }
}

// Copyright (c) 2026 Sanad Hamad. All rights reserved. See LICENSE.
