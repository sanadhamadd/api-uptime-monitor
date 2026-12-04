package io.github.sanadhamadd.uptimemonitor.monitor;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.Optional;

public interface MonitorRepository extends JpaRepository<Monitor, Long> {

    /** The status stored in the database right now, or empty when the monitor no longer exists. */
    @Query("select m.status from Monitor m where m.id = :id")
    Optional<MonitorStatus> findStatusById(Long id);

    /**
     * Changes a monitor's status, but only if it is still {@code from}. Returns 1
     * when it changed and 0 when another check changed it first or the monitor
     * no longer exists. The database compares and changes in one step, so two
     * checks that finish at the same time cannot both report the same change.
     */
    @Transactional
    @Modifying
    @Query("update Monitor m set m.status = :to, m.statusChangedAt = :changedAt "
            + "where m.id = :id and m.status = :from")
    int changeStatus(Long id, MonitorStatus from, MonitorStatus to, Instant changedAt);
}

// Copyright (c) 2026 Sanad Hamad. All rights reserved. See LICENSE.
