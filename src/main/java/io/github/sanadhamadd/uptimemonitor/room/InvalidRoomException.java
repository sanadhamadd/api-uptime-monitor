package io.github.sanadhamadd.uptimemonitor.room;

/**
 * Thrown when a room is given values it cannot hold, such as a blank name or
 * a monitor that does not exist. Becomes a 400 response.
 */
public class InvalidRoomException extends IllegalArgumentException {

    public InvalidRoomException(String message) {
        super(message);
    }
}

// Copyright (c) 2026 Sanad Hamad. All rights reserved. See LICENSE.
