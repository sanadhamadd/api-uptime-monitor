package io.github.sanadhamadd.uptimemonitor.room;

import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.net.URI;
import java.util.List;

/**
 * Serves the HTTP calls for rooms.
 *
 * GET    /api/rooms        list all rooms
 * GET    /api/rooms/{id}   get one room               200 or 404
 * POST   /api/rooms        create a room              201 or 400
 * PUT    /api/rooms/{id}   replace a room             200, 400 or 404
 * DELETE /api/rooms/{id}   delete a room              204 or 404
 */
@RestController
@RequestMapping("/api/rooms")
public class RoomController {

    private final RoomService roomService;

    public RoomController(RoomService roomService) {
        this.roomService = roomService;
    }

    @GetMapping
    public List<RoomResponse> list() {
        return roomService.findAll().stream()
                .map(RoomResponse::from)
                .toList();
    }

    @GetMapping("/{id}")
    public RoomResponse get(@PathVariable Long id) {
        return RoomResponse.from(roomService.findById(id));
    }

    @PostMapping
    public ResponseEntity<RoomResponse> create(@Valid @RequestBody RoomRequest request) {
        Room created = roomService.create(request.name(), request.monitorIds());
        URI location = URI.create("/api/rooms/" + created.getId());
        return ResponseEntity.created(location).body(RoomResponse.from(created));
    }

    @PutMapping("/{id}")
    public RoomResponse update(@PathVariable Long id, @Valid @RequestBody RoomRequest request) {
        return RoomResponse.from(roomService.update(id, request.name(), request.monitorIds()));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable Long id) {
        roomService.delete(id);
        return ResponseEntity.noContent().build();
    }
}

// Copyright (c) 2026 Sanad Hamad. All rights reserved. See LICENSE.
