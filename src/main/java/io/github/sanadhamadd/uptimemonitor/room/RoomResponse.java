package io.github.sanadhamadd.uptimemonitor.room;

import java.util.List;

/** The JSON the API returns for a room. */
public record RoomResponse(Long id, String name, List<Long> monitorIds) {

    public static RoomResponse from(Room room) {
        return new RoomResponse(room.getId(), room.getName(), room.getMonitorIds());
    }
}

// Copyright (c) 2026 Sanad Hamad. All rights reserved. See LICENSE.
