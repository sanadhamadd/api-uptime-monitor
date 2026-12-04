package io.github.sanadhamadd.uptimemonitor.check;

import org.springframework.data.domain.Limit;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Optional;

/**
 * Stores check records. Spring Data writes the queries from the method names.
 * The id is the tie-breaker, so two checks in the same instant keep their order.
 */
public interface CheckRecordRepository extends JpaRepository<CheckRecord, Long> {

    /** The newest records of one monitor, newest first. */
    List<CheckRecord> findByMonitorIdOrderByCheckedAtDescIdDesc(Long monitorId, Limit limit);

    /** Every record of one monitor. */
    List<CheckRecord> findByMonitorId(Long monitorId);

    /** Deletes every record of one monitor and returns how many there were. */
    @Transactional
    @Modifying
    @Query("delete from CheckRecord r where r.monitor.id = :monitorId")
    int deleteByMonitorId(Long monitorId);

    /** The most recent record of one monitor, if it has been checked. */
    Optional<CheckRecord> findFirstByMonitorIdOrderByCheckedAtDescIdDesc(Long monitorId);
}

// Copyright (c) 2026 Sanad Hamad. All rights reserved. See LICENSE.
