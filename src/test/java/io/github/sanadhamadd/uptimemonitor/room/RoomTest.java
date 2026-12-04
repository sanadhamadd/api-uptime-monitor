package io.github.sanadhamadd.uptimemonitor.room;

import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class RoomTest {

    @Test
    void keepsItsNameWithoutSurroundingSpaces() {
        assertEquals("Shop", new Room("  Shop ", List.of()).getName());
    }

    @Test
    void mayBeEmpty() {
        assertTrue(new Room("Shop", List.of()).getMonitorIds().isEmpty());
    }

    @Test
    void rejectsABlankName() {
        assertThrows(InvalidRoomException.class, () -> new Room(" ", List.of()));
    }

    @Test
    void rejectsANameThatIsTooLong() {
        assertThrows(InvalidRoomException.class, () -> new Room("a".repeat(Room.MAX_NAME_LENGTH + 1), List.of()));
    }

    @Test
    void rejectsAMissingListOfMonitors() {
        assertThrows(InvalidRoomException.class, () -> new Room("Shop", null));
    }

    @Test
    void anInvalidUpdateLeavesTheRoomUnchanged() {
        Room room = new Room("Shop", List.of());

        assertThrows(InvalidRoomException.class, () -> room.update("", List.of()));

        assertEquals("Shop", room.getName());
    }
}

// Copyright (c) 2026 Sanad Hamad. All rights reserved. See LICENSE.
