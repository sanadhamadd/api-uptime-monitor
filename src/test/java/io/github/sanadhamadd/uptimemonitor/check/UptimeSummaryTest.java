package io.github.sanadhamadd.uptimemonitor.check;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;

/** Tests how the summary turns the database's totals into figures. No database is needed. */
class UptimeSummaryTest {

    @Test
    void hasNoFiguresWhenThereAreNoChecks() {
        UptimeSummary summary = UptimeSummary.of(1L, new UptimeTotals(0L, 0L, null), null);

        assertEquals(0, summary.totalChecks());
        assertNull(summary.uptimePercent());
        assertNull(summary.averageResponseTimeMillis());
        assertNull(summary.lastCheck());
    }

    @Test
    void roundsTheShareOfChecksThatWereUpToTwoDecimals() {
        UptimeSummary summary = UptimeSummary.of(1L, new UptimeTotals(3L, 2L, 20.0), null);

        assertEquals(3, summary.totalChecks());
        assertEquals(2, summary.upChecks());
        assertEquals(66.67, summary.uptimePercent());
    }

    @Test
    void roundsTheAverageResponseTimeToWholeMilliseconds() {
        assertEquals(21, UptimeSummary.of(1L, new UptimeTotals(2L, 2L, 20.5), null).averageResponseTimeMillis());
    }

    @Test
    void hasNoAverageWhenNoCheckGotAnAnswer() {
        UptimeSummary summary = UptimeSummary.of(1L, new UptimeTotals(1L, 0L, null), null);

        assertEquals(0.0, summary.uptimePercent());
        assertNull(summary.averageResponseTimeMillis());
    }

    @Test
    void reportsTheLastCheck() {
        CheckRecord last = new CheckRecord(null, CheckResult.down(503, 10, "down"));

        UptimeSummary summary = UptimeSummary.of(1L, new UptimeTotals(1L, 0L, 10.0), last);

        assertFalse(summary.lastCheck().up());
        assertEquals(503, summary.lastCheck().statusCode());
    }

    @Test
    void shortensAVeryLongMessageBeforeItIsStored() {
        String longMessage = "x".repeat(CheckRecord.MAX_MESSAGE_LENGTH + 50);

        CheckRecord stored = new CheckRecord(null, CheckResult.down(500, 1, longMessage));

        assertEquals(CheckRecord.MAX_MESSAGE_LENGTH, stored.getMessage().length());
    }
}

// Copyright (c) 2026 Sanad Hamad. All rights reserved. See LICENSE.
