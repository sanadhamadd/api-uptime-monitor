package io.github.sanadhamadd.uptimemonitor.check;

import com.fasterxml.jackson.databind.JsonNode;
import io.github.sanadhamadd.uptimemonitor.monitor.Monitor;
import io.github.sanadhamadd.uptimemonitor.monitor.MonitorRepository;
import io.github.sanadhamadd.uptimemonitor.monitor.MonitorService;
import io.github.sanadhamadd.uptimemonitor.monitor.MonitorStatus;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Tests the stored history, the uptime figures and the automatic checks.
 * Monitors point back at this application, so no internet connection is needed.
 * Calling a local port needs uptime.allow-private-targets, as in the dev profile.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = "uptime.allow-private-targets=true")
class CheckHistoryTests {

    @LocalServerPort
    private int port;

    @Autowired
    private TestRestTemplate restTemplate;

    @Autowired
    private MonitorRepository monitorRepository;

    @Autowired
    private CheckRecordRepository checkRecordRepository;

    @Autowired
    private MonitorService monitorService;

    @Autowired
    private CheckService checkService;

    @BeforeEach
    void emptyTheDatabase() {
        checkRecordRepository.deleteAll();
        monitorRepository.deleteAll();
    }

    @Test
    void everyCheckIsStoredAndListedNewestFirst() {
        Monitor monitor = save("/hello", null);
        post("/check", monitor);
        monitorService.update(monitor.getId(), "Now down", url("/hello"), 60, "Goodbye", null);
        post("/check", monitor);

        JsonNode history = get("/checks", monitor).getBody();

        assertEquals(2, history.size());
        assertFalse(history.get(0).get("up").asBoolean());
        assertTrue(history.get(1).get("up").asBoolean());
    }

    @Test
    void theHistoryReturnsAtMostTheRequestedNumberOfChecks() {
        Monitor monitor = save("/hello", null);
        for (int i = 0; i < 3; i++) {
            post("/check", monitor);
        }

        JsonNode history = restTemplate.getForEntity(
                "/api/monitors/" + monitor.getId() + "/checks?limit=2", JsonNode.class).getBody();

        assertEquals(2, history.size());
    }

    @Test
    void aLimitOutsideOneToOneHundredReturns400() {
        Monitor monitor = save("/hello", null);

        for (String limit : new String[] {"0", "101", "abc"}) {
            ResponseEntity<JsonNode> response = restTemplate.getForEntity(
                    "/api/monitors/" + monitor.getId() + "/checks?limit=" + limit, JsonNode.class);
            assertEquals(HttpStatus.BAD_REQUEST, response.getStatusCode(), "limit=" + limit);
        }
    }

    @Test
    void aLimitThatIsTooLargeIsNamedInTheError() {
        Monitor monitor = save("/hello", null);

        JsonNode error = restTemplate.getForEntity(
                "/api/monitors/" + monitor.getId() + "/checks?limit=101", JsonNode.class).getBody();

        assertEquals("must be less than or equal to 100", error.get("errors").get("limit").asText());
    }

    @Test
    void uptimeIsTheShareOfChecksThatWereUp() {
        Monitor monitor = save("/hello", null);
        post("/check", monitor);
        monitorService.update(monitor.getId(), "Now down", url("/hello"), 60, "Goodbye", null);
        post("/check", monitor);

        JsonNode uptime = get("/uptime", monitor).getBody();

        assertEquals(2, uptime.get("totalChecks").asInt());
        assertEquals(1, uptime.get("upChecks").asInt());
        assertEquals(50.0, uptime.get("uptimePercent").asDouble());
        assertFalse(uptime.get("lastCheck").get("up").asBoolean());
    }

    @Test
    void aMonitorThatWasNeverCheckedHasNoUptimeYet() {
        Monitor monitor = save("/hello", null);

        JsonNode uptime = get("/uptime", monitor).getBody();

        assertEquals(0, uptime.get("totalChecks").asInt());
        assertTrue(uptime.get("uptimePercent").isNull());
        assertTrue(uptime.get("lastCheck").isNull());
    }

    @Test
    void aNewUrlStartsANewHistoryAndStatus() {
        Monitor monitor = save("/hello", null);
        post("/check", monitor);
        assertEquals(1, checkRecordRepository.count());

        Monitor moved = monitorService.update(monitor.getId(), "Moved", url("/api/monitors"), 60, null, null);

        assertEquals(MonitorStatus.UNKNOWN, moved.getStatus());
        assertNull(moved.getStatusChangedAt());
        assertEquals(0, get("/checks", monitor).getBody().size());
        assertEquals(0, get("/uptime", monitor).getBody().get("totalChecks").asInt());
    }

    @Test
    void keepingTheSameUrlKeepsTheHistory() {
        Monitor monitor = save("/hello", null);
        post("/check", monitor);

        monitorService.update(monitor.getId(), "Renamed", url("/hello"), 30, "Hello", "ops@example.com");

        assertEquals(1, get("/checks", monitor).getBody().size());
        assertEquals(MonitorStatus.UP, monitorService.findById(monitor.getId()).getStatus());
    }

    @Test
    void historyAndUptimeOfAnUnknownMonitorReturn404() {
        assertEquals(HttpStatus.NOT_FOUND,
                restTemplate.getForEntity("/api/monitors/999999/checks", JsonNode.class).getStatusCode());
        assertEquals(HttpStatus.NOT_FOUND,
                restTemplate.getForEntity("/api/monitors/999999/uptime", JsonNode.class).getStatusCode());
    }

    @Test
    void deletingAMonitorDeletesItsHistory() {
        Monitor monitor = save("/hello", null);
        post("/check", monitor);
        assertEquals(1, checkRecordRepository.count());

        restTemplate.delete("/api/monitors/" + monitor.getId());

        assertEquals(0, checkRecordRepository.count());
    }

    @Test
    void theSchedulerChecksDueMonitorsOnlyOncePerInterval() {
        save("/hello", null);
        save("/no-such-page", null);
        CheckScheduler scheduler = new CheckScheduler(monitorService, checkService, checkRecordRepository);

        assertEquals(2, scheduler.checkDueMonitors());
        assertEquals(0, scheduler.checkDueMonitors());
        assertEquals(2, checkRecordRepository.count());
    }

    private String url(String path) {
        return "http://localhost:" + port + path;
    }

    private Monitor save(String path, String expectedKeyword) {
        return monitorRepository.save(new Monitor("Test", url(path), 60, expectedKeyword));
    }

    private void post(String action, Monitor monitor) {
        restTemplate.postForEntity("/api/monitors/" + monitor.getId() + action, null, JsonNode.class);
    }

    private ResponseEntity<JsonNode> get(String what, Monitor monitor) {
        return restTemplate.getForEntity("/api/monitors/" + monitor.getId() + what, JsonNode.class);
    }
}

// Copyright (c) 2026 Sanad Hamad. All rights reserved. See LICENSE.
