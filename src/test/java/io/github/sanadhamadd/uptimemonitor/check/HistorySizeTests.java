package io.github.sanadhamadd.uptimemonitor.check;

import io.github.sanadhamadd.uptimemonitor.monitor.Monitor;
import io.github.sanadhamadd.uptimemonitor.monitor.MonitorRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.data.domain.Limit;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;

/** With a history size of 3, only the three newest checks of a monitor are kept. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = {"uptime.allow-private-targets=true", "uptime.history-size=3"})
class HistorySizeTests {

    @LocalServerPort
    private int port;

    @Autowired
    private MonitorRepository monitorRepository;

    @Autowired
    private CheckRecordRepository checkRecordRepository;

    @Autowired
    private CheckService checkService;

    @Test
    void keepsOnlyTheNewestChecksAndCountsUptimeOverThem() {
        Monitor kept = monitorRepository.save(new Monitor("Kept", "http://localhost:" + port + "/hello", 60));
        Monitor other = monitorRepository.save(new Monitor("Other", "http://localhost:" + port + "/hello", 60));
        checkService.check(other.getId());
        for (int i = 0; i < 5; i++) {
            checkService.check(kept.getId());
        }

        List<CheckRecord> stored = checkRecordRepository.findByMonitorIdOrderByCheckedAtDescIdDesc(kept.getId(), Limit.of(10));
        assertEquals(3, stored.size());
        assertEquals(3, checkService.uptime(kept.getId()).totalChecks());
        // Another monitor's history is not touched.
        assertEquals(1, checkService.uptime(other.getId()).totalChecks());
    }
}

// Copyright (c) 2026 Sanad Hamad. All rights reserved. See LICENSE.
