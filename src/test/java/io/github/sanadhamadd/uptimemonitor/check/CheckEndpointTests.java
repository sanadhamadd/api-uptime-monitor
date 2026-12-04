package io.github.sanadhamadd.uptimemonitor.check;

import com.fasterxml.jackson.databind.JsonNode;
import io.github.sanadhamadd.uptimemonitor.monitor.Monitor;
import io.github.sanadhamadd.uptimemonitor.monitor.MonitorRepository;
import io.github.sanadhamadd.uptimemonitor.monitor.SampleMonitorLoader;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;

import java.io.IOException;
import java.net.ServerSocket;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Starts the real application on a free port and checks monitors that point
 * back at it. The application both serves the HTTP call and makes it, so
 * these tests need no internet connection. Checking localhost on a random
 * port needs uptime.allow-private-targets, as in the dev profile.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = "uptime.allow-private-targets=true")
class CheckEndpointTests {

    @LocalServerPort
    private int port;

    @Autowired
    private TestRestTemplate restTemplate;

    @Autowired
    private MonitorRepository monitorRepository;

    @Test
    void everySampleMonitorWatchesThisApplicationAndHasTheExpectedResult() {
        List<Monitor> samples = monitorRepository.saveAll(SampleMonitorLoader.samples("http://localhost:" + port));

        assertEquals(6, samples.size());
        for (Monitor sample : samples) {
            assertTrue(sample.getUrl().startsWith("http://localhost:" + port + "/"), sample.getUrl());
            JsonNode result = check(sample.getId()).getBody();
            boolean failsOnPurpose = sample.getName().contains("fails on purpose");
            assertEquals(!failsOnPurpose, result.get("up").asBoolean(),
                    sample.getName() + ": " + result.get("message").asText());
        }
        assertEquals("This application", samples.get(0).getName());
        assertEquals(404, check(samples.get(5).getId()).getBody().get("statusCode").asInt());
    }

    @Test
    void aUrlThatAnswers200IsUp() {
        Monitor monitor = save("Hello", "/hello", null);

        JsonNode result = check(monitor.getId()).getBody();

        assertTrue(result.get("up").asBoolean());
        assertEquals("Answered with status 200", result.get("message").asText());
    }

    @Test
    void aUrlThatAnswers404IsDown() {
        Monitor monitor = save("Missing page", "/no-such-page", null);

        ResponseEntity<JsonNode> response = check(monitor.getId());

        // The call to this application succeeded; the body reports the monitored URL as down.
        assertEquals(HttpStatus.OK, response.getStatusCode());
        assertFalse(response.getBody().get("up").asBoolean());
        assertEquals(404, response.getBody().get("statusCode").asInt());
    }

    @Test
    void aPageWithoutTheExpectedKeywordIsDown() {
        Monitor monitor = save("Wrong content", "/hello", "Goodbye");

        JsonNode result = check(monitor.getId()).getBody();

        assertFalse(result.get("up").asBoolean());
        assertEquals(200, result.get("statusCode").asInt());
        assertEquals("The page does not contain 'Goodbye'", result.get("message").asText());
    }

    @Test
    void aUrlWhereNothingIsListeningIsDownWithoutAStatusCode() throws IOException {
        int unusedPort;
        try (ServerSocket socket = new ServerSocket(0)) {
            unusedPort = socket.getLocalPort();
        }
        Monitor monitor = monitorRepository.save(
                new Monitor("Nothing there", "http://localhost:" + unusedPort + "/", 60));

        JsonNode result = check(monitor.getId()).getBody();

        assertFalse(result.get("up").asBoolean());
        assertTrue(result.get("statusCode").isNull());
        assertEquals("No response: connection failed", result.get("message").asText());
    }

    @Test
    void checkingAnUnknownMonitorReturns404() {
        ResponseEntity<JsonNode> response = check(999_999L);

        assertEquals(HttpStatus.NOT_FOUND, response.getStatusCode());
        assertEquals("No monitor exists with id 999999", response.getBody().get("detail").asText());
    }

    private Monitor save(String name, String path, String expectedKeyword) {
        return monitorRepository.save(
                new Monitor(name, "http://localhost:" + port + path, 60, expectedKeyword));
    }

    private ResponseEntity<JsonNode> check(Long monitorId) {
        return restTemplate.postForEntity("/api/monitors/" + monitorId + "/check", null, JsonNode.class);
    }
}

// Copyright (c) 2026 Sanad Hamad. All rights reserved. See LICENSE.
