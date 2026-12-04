package io.github.sanadhamadd.uptimemonitor.check;

import org.springframework.data.domain.Limit;
import org.springframework.data.domain.Pageable;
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

    /** Counts and averages one monitor's records in the database, without loading them. */
    @Query("select new io.github.sanadhamadd.uptimemonitor.check.UptimeTotals("
            + "count(r), "
            + "coalesce(sum(case when r.up = true then 1L else 0L end), 0L), "
            + "avg(case when r.statusCode is not null then r.responseTimeMillis else null end)) "
            + "from CheckRecord r where r.monitor.id = :monitorId")
    UptimeTotals totalsFor(Long monitorId);

    /** The ids of one monitor's records, newest first, one page at a time. */
    @Query("select r.id from CheckRecord r where r.monitor.id = :monitorId order by r.id desc")
    List<Long> findIdsNewestFirst(Long monitorId, Pageable page);

    /** Deletes one monitor's records up to and including this id: the oldest ones. */
    @Transactional
    @Modifying
    @Query("delete from CheckRecord r where r.monitor.id = :monitorId and r.id <= :lastIdToDelete")
    int deleteOldest(Long monitorId, Long lastIdToDelete);

    /** Deletes every record of one monitor and returns how many there were. */
    @Transactional
    @Modifying
    @Query("delete from CheckRecord r where r.monitor.id = :monitorId")
    int deleteByMonitorId(Long monitorId);

    /** The most recent record of one monitor, if it has been checked. */
    Optional<CheckRecord> findFirstByMonitorIdOrderByCheckedAtDescIdDesc(Long monitorId);
}

// Copyright (c) 2026 Sanad Hamad. All rights reserved. See LICENSE.
