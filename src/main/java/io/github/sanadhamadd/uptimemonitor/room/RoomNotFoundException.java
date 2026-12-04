package io.github.sanadhamadd.uptimemonitor.room;

/** Thrown when no room exists with the requested id. Becomes a 404 response. */
public class RoomNotFoundException extends RuntimeException {

    public RoomNotFoundException(Long id) {
        super("No room exists with id " + id);
    }
}

// Copyright (c) 2026 Sanad Hamad. All rights reserved. See LICENSE.
