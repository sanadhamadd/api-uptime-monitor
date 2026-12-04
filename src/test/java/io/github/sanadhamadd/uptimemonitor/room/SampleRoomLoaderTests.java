package io.github.sanadhamadd.uptimemonitor.room;

import io.github.sanadhamadd.uptimemonitor.monitor.MonitorRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.annotation.DirtiesContext;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;

/**
 * A fresh start of the application has the sample monitors and two sample
 * rooms that hold all of them between them. This test gets its own context,
 * so no other test has changed the data first.
 */
@SpringBootTest
@DirtiesContext
class SampleRoomLoaderTests {

    @Autowired
    private RoomRepository roomRepository;

    @Autowired
    private MonitorRepository monitorRepository;

    @Autowired
    private RoomService roomService;

    @Test
    void aFreshStartHasAPagesRoomAndAnApiRoom() {
        List<Room> rooms = roomService.findAll();

        assertEquals(List.of("Pages", "API"), rooms.stream().map(Room::getName).toList());
        assertEquals(monitorRepository.count(),
                rooms.get(0).getMonitorIds().size() + rooms.get(1).getMonitorIds().size());
        assertEquals(2, rooms.get(1).getMonitorIds().size());
    }
}

// Copyright (c) 2026 Sanad Hamad. All rights reserved. See LICENSE.
