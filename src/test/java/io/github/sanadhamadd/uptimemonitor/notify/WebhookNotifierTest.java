package io.github.sanadhamadd.uptimemonitor.notify;

import com.fasterxml.jackson.databind.SerializationFeature;
import com.sun.net.httpserver.HttpServer;
import io.github.sanadhamadd.uptimemonitor.UptimeProperties;
import io.github.sanadhamadd.uptimemonitor.monitor.MonitorStatus;
import io.github.sanadhamadd.uptimemonitor.monitor.StatusChange;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.converter.json.Jackson2ObjectMapperBuilder;
import org.springframework.http.converter.json.MappingJackson2HttpMessageConverter;
import org.springframework.util.unit.DataSize;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

import java.io.IOException;
import java.net.InetSocketAddress;
import java.net.ServerSocket;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicReference;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Tests the webhook notifier against a small HTTP server started on this
 * machine by the test, so no internet connection is needed.
 */
class WebhookNotifierTest {

    private static final UptimeProperties PROPERTIES = new UptimeProperties(false, null,
            DataSize.ofMegabytes(1), Duration.ofSeconds(2), Duration.ofSeconds(2), Duration.ofSeconds(4), 1000);

    private static final StatusChange CHANGE = new StatusChange(7L, "Shop", "https://shop.example", "ops@shop.example",
            MonitorStatus.UP, MonitorStatus.DOWN, "Expected a 2xx status but got 503",
            Instant.parse("2026-11-30T12:00:00Z"));

    private HttpServer server;
    private final AtomicReference<String> receivedBody = new AtomicReference<>();
    private final AtomicReference<String> receivedContentType = new AtomicReference<>();
    private final AtomicReference<String> receivedContentLength = new AtomicReference<>();

    @BeforeEach
    void startServer() throws IOException {
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/hook", exchange -> {
            receivedContentType.set(exchange.getRequestHeaders().getFirst("Content-Type"));
            receivedContentLength.set(exchange.getRequestHeaders().getFirst("Content-Length"));
            receivedBody.set(new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8));
            exchange.sendResponseHeaders(204, -1);
            exchange.close();
        });
        // Each request is handled on its own thread, so the server never waits on itself.
        server.setExecutor(Executors.newCachedThreadPool());
        server.start();
    }

    @AfterEach
    void stopServer() {
        server.stop(0);
    }

    /** A builder with the same JSON settings Spring Boot uses, such as dates as text. */
    private static RestClient.Builder builder() {
        return RestClient.builder().messageConverters(converters -> converters.add(0,
                new MappingJackson2HttpMessageConverter(Jackson2ObjectMapperBuilder.json()
                        .featuresToDisable(SerializationFeature.WRITE_DATES_AS_TIMESTAMPS)
                        .build())));
    }

    @Test
    void postsTheChangeAsJson() {
        String url = "http://127.0.0.1:" + server.getAddress().getPort() + "/hook";

        new WebhookNotifier(url, PROPERTIES, builder()).notify(CHANGE);

        assertTrue(receivedContentType.get().startsWith("application/json"));
        String body = receivedBody.get();
        assertTrue(body.contains("\"monitorId\":7"), body);
        assertTrue(body.contains("\"monitorName\":\"Shop\""), body);
        assertTrue(body.contains("\"alertContact\":\"ops@shop.example\""), body);
        assertTrue(body.contains("\"from\":\"UP\""), body);
        assertTrue(body.contains("\"to\":\"DOWN\""), body);
        assertTrue(body.contains("\"changedAt\":\"2026-11-30T12:00:00Z\""), body);
        // A receiver that needs to know the body's length up front can read it.
        assertEquals(String.valueOf(body.getBytes(StandardCharsets.UTF_8).length), receivedContentLength.get());
    }

    @Test
    void failsWithAnExceptionWhenTheWebhookCannotBeReached() throws IOException {
        int unusedPort;
        try (ServerSocket socket = new ServerSocket(0)) {
            unusedPort = socket.getLocalPort();
        }
        WebhookNotifier notifier = new WebhookNotifier("http://127.0.0.1:" + unusedPort + "/hook", PROPERTIES, builder());

        // The check service catches this, so a broken webhook never stops a check.
        assertThrows(RestClientException.class, () -> notifier.notify(CHANGE));
    }

    @Test
    void refusesAMissingOrMalformedUrlAtStartup() {
        for (String url : new String[] {"", "ftp://example.com", "http://"}) {
            IllegalArgumentException exception = assertThrows(IllegalArgumentException.class,
                    () -> new WebhookNotifier(url, PROPERTIES, builder()), url);
            assertTrue(exception.getMessage().startsWith("uptime.webhook-url"), url);
        }
    }

    @Test
    void isNotCreatedWhenNoWebhookUrlIsSet() {
        assertEquals("uptime.webhook-url",
                WebhookNotifier.class.getAnnotation(
                        org.springframework.boot.autoconfigure.condition.ConditionalOnProperty.class).name()[0]);
    }
}

// Copyright (c) 2026 Sanad Hamad. All rights reserved. See LICENSE.
