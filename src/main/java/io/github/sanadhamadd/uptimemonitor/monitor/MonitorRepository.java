package io.github.sanadhamadd.uptimemonitor.monitor;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;

public interface MonitorRepository extends JpaRepository<Monitor, Long> {

    /**
     * Sets a monitor's status, but only if it is different from the current one.
     * Returns 1 when the status changed and 0 when it did not, or when the
     * monitor no longer exists. Because the database compares and changes the
     * status in one step, two checks that finish at the same time cannot both
     * report the same change.
     */
    @Transactional
    @Modifying
    @Query("update Monitor m set m.status = :status, m.statusChangedAt = :changedAt "
            + "where m.id = :id and m.status <> :status")
    int updateStatus(Long id, MonitorStatus status, Instant changedAt);
}

// Copyright (c) 2026 Sanad Hamad. All rights reserved. See LICENSE.
