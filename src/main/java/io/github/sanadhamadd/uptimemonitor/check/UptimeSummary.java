package io.github.sanadhamadd.uptimemonitor.check;

/**
 * Figures about the stored checks of one monitor.
 *
 * @param uptimePercent             the share of checks that were up, from 0 to 100,
 *                                  or null when the monitor has not been checked
 * @param averageResponseTimeMillis the average response time of the checks that
 *                                  got an answer, or null when none did
 */
public record UptimeSummary(
        Long monitorId,
        int totalChecks,
        int upChecks,
        Double uptimePercent,
        Long averageResponseTimeMillis,
        CheckRecordResponse lastCheck) {

    /** Works out the summary from the totals the database added up and the latest check, if any. */
    public static UptimeSummary of(Long monitorId, UptimeTotals totals, CheckRecord lastCheck) {
        int total = totals.checks().intValue();
        int up = totals.upChecks().intValue();
        // Rounded to two decimals, for example 99.31
        Double uptimePercent = total == 0 ? null : Math.round(up * 10_000.0 / total) / 100.0;
        Long averageResponseTime = totals.averageResponseTimeMillis() == null
                ? null : Math.round(totals.averageResponseTimeMillis());
        CheckRecordResponse last = lastCheck == null ? null : CheckRecordResponse.from(lastCheck);
        return new UptimeSummary(monitorId, total, up, uptimePercent, averageResponseTime, last);
    }
}

// Copyright (c) 2026 Sanad Hamad. All rights reserved. See LICENSE.
