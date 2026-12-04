package io.github.sanadhamadd.uptimemonitor.check;

import com.fasterxml.jackson.databind.JsonNode;
import io.github.sanadhamadd.uptimemonitor.monitor.Monitor;
import io.github.sanadhamadd.uptimemonitor.monitor.MonitorRepository;
import io.github.sanadhamadd.uptimemonitor.monitor.MonitorService;
import io.github.sanadhamadd.uptimemonitor.monitor.MonitorStatus;
import jakarta.servlet.http.HttpServletRequest;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;

/**
 * A monitor given a new URL while its old URL is being called. The old URL
 * here is a test-only endpoint that moves the monitor and then answers 500, so
 * the old result would wrongly mark the new URL as down if it were kept.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = "uptime.allow-private-targets=true")
@Import(MoveDuringCheckTests.MovingEndpoint.class)
class MoveDuringCheckTests {

    @RestController
    static class MovingEndpoint {

        private final MonitorService monitorService;

        MovingEndpoint(MonitorService monitorService) {
            this.monitorService = monitorService;
        }

        @GetMapping("/test/move-monitor/{id}")
        ResponseEntity<String> moveAndFail(@PathVariable Long id, HttpServletRequest request) {
            monitorService.update(id, "Moved", "http://localhost:" + request.getServerPort() + "/hello", 60, null, null);
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body("old address failing");
        }
    }

    @LocalServerPort
    private int port;

    @Autowired
    private TestRestTemplate restTemplate;

    @Autowired
    private MonitorRepository monitorRepository;

    @Autowired
    private CheckRecordRepository checkRecordRepository;

    @Test
    void theOldUrlsResultIsNotKeptForTheNewUrl() {
        Monitor monitor = monitorRepository.save(new Monitor("Moving", "http://localhost:" + port + "/hello", 60));
        monitor.update("Moving", "http://localhost:" + port + "/test/move-monitor/" + monitor.getId(), 60, null, null);
        monitorRepository.save(monitor);

        ResponseEntity<JsonNode> response = restTemplate.postForEntity(
                "/api/monitors/" + monitor.getId() + "/check", null, JsonNode.class);

        // The caller still sees what the old URL answered...
        assertEquals(HttpStatus.OK, response.getStatusCode());
        assertFalse(response.getBody().get("up").asBoolean());
        // ...but the monitor, now at /hello, is not marked down by it.
        Monitor moved = monitorRepository.findById(monitor.getId()).orElseThrow();
        assertEquals("http://localhost:" + port + "/hello", moved.getUrl());
        assertEquals(MonitorStatus.UNKNOWN, moved.getStatus());
        assertEquals(0, checkRecordRepository.totalsFor(monitor.getId()).checks());
    }
}

// Copyright (c) 2026 Sanad Hamad. All rights reserved. See LICENSE.
