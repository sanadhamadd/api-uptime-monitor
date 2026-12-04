package io.github.sanadhamadd.uptimemonitor.room;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.util.List;

/**
 * The JSON body a client sends to create or replace a room: its name and the
 * ids of the monitors it holds. The list may be empty, and an id that appears
 * twice counts once.
 */
public record RoomRequest(

        @NotBlank(message = "must not be blank")
        @Size(max = Room.MAX_NAME_LENGTH, message = "must be at most {max} characters")
        String name,

        @NotNull(message = "must be a list of monitor ids, which may be empty")
        @Size(max = Room.MAX_MONITORS, message = "must hold at most {max} monitors")
        List<@NotNull(message = "must not contain null") Long> monitorIds) {
}

// Copyright (c) 2026 Sanad Hamad. All rights reserved. See LICENSE.
