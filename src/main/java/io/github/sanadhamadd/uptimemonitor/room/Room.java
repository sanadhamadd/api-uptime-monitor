package io.github.sanadhamadd.uptimemonitor.room;

import io.github.sanadhamadd.uptimemonitor.monitor.Monitor;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.ForeignKey;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.JoinTable;
import jakarta.persistence.ManyToMany;
import jakarta.persistence.Table;

import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

/**
 * A named group of monitors that are looked at together, such as "Shop" or
 * "Internal tools". A monitor can be in several rooms, and a room does not
 * own its monitors: deleting a room leaves them alone.
 *
 * Like a monitor, a room has no setters. It changes only through
 * {@link #update}, which applies the same rules as the constructor.
 */
@Entity
@Table(name = "rooms")
public class Room {

    public static final int MAX_NAME_LENGTH = 100;
    public static final int MAX_MONITORS = 100;

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = MAX_NAME_LENGTH)
    private String name;

    // The link table has one row per monitor in a room. Deleting a monitor
    // deletes its rows here, so it simply disappears from every room.
    @ManyToMany(fetch = FetchType.EAGER)
    @JoinTable(name = "room_monitors",
            joinColumns = @JoinColumn(name = "room_id"),
            inverseJoinColumns = @JoinColumn(name = "monitor_id",
                    foreignKey = @ForeignKey(name = "fk_room_monitors_monitor", foreignKeyDefinition =
                            "foreign key (monitor_id) references monitors (id) on delete cascade")))
    private Set<Monitor> monitors = new LinkedHashSet<>();

    /** Required by JPA. Application code uses the public constructor. */
    protected Room() {
    }

    public Room(String name, Collection<Monitor> monitors) {
        update(name, monitors);
    }

    public void update(String name, Collection<Monitor> monitors) {
        if (name == null || name.isBlank()) {
            throw new InvalidRoomException("The room name must not be blank");
        }
        name = name.strip();
        if (name.length() > MAX_NAME_LENGTH) {
            throw new InvalidRoomException("The room name must be at most " + MAX_NAME_LENGTH + " characters");
        }
        if (monitors == null) {
            throw new InvalidRoomException("The room needs a list of monitors, which may be empty");
        }
        if (monitors.size() > MAX_MONITORS) {
            throw new InvalidRoomException("A room holds at most " + MAX_MONITORS + " monitors");
        }
        this.name = name;
        this.monitors.clear();
        this.monitors.addAll(monitors);
    }

    public Long getId() {
        return id;
    }

    public String getName() {
        return name;
    }

    /** Returns the ids of the monitors in this room, smallest first. */
    public List<Long> getMonitorIds() {
        List<Long> ids = new ArrayList<>();
        for (Monitor monitor : monitors) {
            ids.add(monitor.getId());
        }
        ids.sort(Comparator.naturalOrder());
        return ids;
    }

    @Override
    public String toString() {
        return String.format("Room[id=%d, name='%s', monitors=%s]", id, name, getMonitorIds());
    }
}

// Copyright (c) 2026 Sanad Hamad. All rights reserved. See LICENSE.
