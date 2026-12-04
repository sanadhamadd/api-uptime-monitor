package io.github.sanadhamadd.uptimemonitor.statuspage;

import io.github.sanadhamadd.uptimemonitor.check.CheckService;
import io.github.sanadhamadd.uptimemonitor.check.UptimeSummary;
import io.github.sanadhamadd.uptimemonitor.monitor.Monitor;
import io.github.sanadhamadd.uptimemonitor.monitor.MonitorService;
import io.github.sanadhamadd.uptimemonitor.monitor.MonitorStatus;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;

import java.time.Instant;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.List;

/**
 * Serves the status page: an HTML page that lists every monitor with its
 * status and uptime, for people rather than programs.
 *
 * GET /   the status page   200
 *
 * The page shows names and figures, not URLs, because it is open to anyone
 * who can reach the application, even when an API key protects /api.
 */
@Controller
public class StatusPageController {

    private static final DateTimeFormatter TIME =
            DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss 'UTC'").withZone(ZoneOffset.UTC);

    private final MonitorService monitorService;
    private final CheckService checkService;

    public StatusPageController(MonitorService monitorService, CheckService checkService) {
        this.monitorService = monitorService;
        this.checkService = checkService;
    }

    @GetMapping("/")
    public String statusPage(Model model) {
        List<StatusRow> rows = monitorService.findAll().stream()
                .map(this::toRow)
                .toList();
        model.addAttribute("rows", rows);
        model.addAttribute("generatedAt", TIME.format(Instant.now()));
        // The name of the template: src/main/resources/templates/status.html
        return "status";
    }

    private StatusRow toRow(Monitor monitor) {
        UptimeSummary summary = checkService.uptime(monitor.getId());
        String uptime = summary.uptimePercent() == null ? "–" : summary.uptimePercent() + " %";
        String responseTime = summary.lastCheck() == null || summary.lastCheck().statusCode() == null
                ? "–" : summary.lastCheck().responseTimeMillis() + " ms";
        String lastChecked = summary.lastCheck() == null ? "Not yet" : TIME.format(summary.lastCheck().checkedAt());
        return new StatusRow(monitor.getName(), monitor.getStatus().name(), labelOf(monitor.getStatus()),
                uptime, responseTime, lastChecked, monitor.getIntervalSeconds());
    }

    /** The words a visitor reads for a status. */
    private static String labelOf(MonitorStatus status) {
        return switch (status) {
            case UP -> "Working";
            case DOWN -> "Down";
            case UNKNOWN -> "Not checked yet";
        };
    }
}

// Copyright (c) 2026 Sanad Hamad. All rights reserved. See LICENSE.
