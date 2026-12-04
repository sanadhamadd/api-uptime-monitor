package io.github.sanadhamadd.uptimemonitor.room;

import io.github.sanadhamadd.uptimemonitor.monitor.Monitor;
import io.github.sanadhamadd.uptimemonitor.monitor.MonitorService;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;

import java.util.List;

/**
 * Adds two sample rooms when the application starts with no rooms, so the
 * Rooms page has something to show straight away: one with the application's
 * pages and one with its API. It runs after the sample monitors are added.
 */
@Component
@Order(2)
public class SampleRoomLoader implements ApplicationRunner {

    private final RoomRepository roomRepository;
    private final MonitorService monitorService;

    public SampleRoomLoader(RoomRepository roomRepository, MonitorService monitorService) {
        this.roomRepository = roomRepository;
        this.monitorService = monitorService;
    }

    @Override
    public void run(ApplicationArguments arguments) {
        List<Monitor> monitors = monitorService.findAll();
        if (roomRepository.count() > 0 || monitors.isEmpty()) {
            return;
        }
        List<Monitor> api = monitors.stream().filter(SampleRoomLoader::isApi).toList();
        List<Monitor> pages = monitors.stream().filter(monitor -> !isApi(monitor)).toList();
        roomRepository.save(new Room("Pages", pages));
        roomRepository.save(new Room("API", api));
    }

    /** True for a monitor that watches an endpoint for programs rather than a page for people. */
    private static boolean isApi(Monitor monitor) {
        return monitor.getUrl().contains("/api/") || monitor.getUrl().endsWith("/hello");
    }
}

// Copyright (c) 2026 Sanad Hamad. All rights reserved. See LICENSE.
