package io.github.sanadhamadd.uptimemonitor.check;

import com.fasterxml.jackson.databind.JsonNode;
import io.github.sanadhamadd.uptimemonitor.monitor.Monitor;
import io.github.sanadhamadd.uptimemonitor.monitor.MonitorRepository;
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
 * A monitor deleted while its URL is being called. The URL here is a test-only
 * endpoint that deletes the monitor and then answers, so the timing is exact.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = "uptime.allow-private-targets=true")
@Import(DeleteDuringCheckTests.DeletingEndpoint.class)
class DeleteDuringCheckTests {

    @RestController
    static class DeletingEndpoint {

        private final MonitorRepository monitorRepository;

        DeletingEndpoint(MonitorRepository monitorRepository) {
            this.monitorRepository = monitorRepository;
        }

        @GetMapping("/test/delete-monitor/{id}")
        String deleteAndAnswer(@PathVariable Long id) {
            monitorRepository.deleteById(id);
            return "deleted";
        }
    }

    @LocalServerPort
    private int port;

    @Autowired
    private TestRestTemplate restTemplate;

    @Autowired
    private MonitorRepository monitorRepository;

    @Test
    void checkingAMonitorThatIsDeletedDuringTheCheckReturns404() {
        Monitor monitor = monitorRepository.save(new Monitor("Goes away", "http://localhost:" + port + "/hello", 60));
        monitor.update("Goes away", "http://localhost:" + port + "/test/delete-monitor/" + monitor.getId(), 60, null, null);
        monitorRepository.save(monitor);

        ResponseEntity<JsonNode> response = restTemplate.postForEntity(
                "/api/monitors/" + monitor.getId() + "/check", null, JsonNode.class);

        assertEquals(HttpStatus.NOT_FOUND, response.getStatusCode());
        assertEquals("No monitor exists with id " + monitor.getId(), response.getBody().get("detail").asText());
        assertFalse(monitorRepository.existsById(monitor.getId()));
    }
}

// Copyright (c) 2026 Sanad Hamad. All rights reserved. See LICENSE.
