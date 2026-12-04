package io.github.sanadhamadd.uptimemonitor.room;

import io.github.sanadhamadd.uptimemonitor.monitor.Monitor;
import io.github.sanadhamadd.uptimemonitor.monitor.MonitorNotFoundException;
import io.github.sanadhamadd.uptimemonitor.monitor.MonitorService;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.List;
import java.util.TreeSet;

/** The operations the application offers on rooms. */
@Service
public class RoomService {

    private final RoomRepository roomRepository;
    private final MonitorService monitorService;

    public RoomService(RoomRepository roomRepository, MonitorService monitorService) {
        this.roomRepository = roomRepository;
        this.monitorService = monitorService;
    }

    public List<Room> findAll() {
        return roomRepository.findAll(Sort.by("id"));
    }

    public Room findById(Long id) {
        return roomRepository.findById(id)
                .orElseThrow(() -> new RoomNotFoundException(id));
    }

    public Room create(String name, List<Long> monitorIds) {
        return roomRepository.save(new Room(name, monitorsWithIds(monitorIds)));
    }

    public Room update(Long id, String name, List<Long> monitorIds) {
        Room room = findById(id);
        room.update(name, monitorsWithIds(monitorIds));
        return roomRepository.save(room);
    }

    public void delete(Long id) {
        roomRepository.delete(findById(id));
    }

    /**
     * Looks up each monitor once, in id order. A room that names a monitor
     * which does not exist is a mistake in the request, not a missing page,
     * so it becomes an InvalidRoomException (400) rather than a 404.
     */
    private List<Monitor> monitorsWithIds(List<Long> monitorIds) {
        if (monitorIds == null) {
            throw new InvalidRoomException("The room needs a list of monitors, which may be empty");
        }
        List<Monitor> monitors = new ArrayList<>();
        for (Long monitorId : new TreeSet<>(monitorIds)) {
            try {
                monitors.add(monitorService.findById(monitorId));
            } catch (MonitorNotFoundException exception) {
                throw new InvalidRoomException(exception.getMessage());
            }
        }
        return monitors;
    }
}

// Copyright (c) 2026 Sanad Hamad. All rights reserved. See LICENSE.
