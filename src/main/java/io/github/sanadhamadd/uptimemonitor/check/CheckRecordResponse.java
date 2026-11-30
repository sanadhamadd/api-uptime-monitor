package io.github.sanadhamadd.uptimemonitor.check;

import java.time.Instant;

/** The JSON the API returns for one stored check. */
public record CheckRecordResponse(
        boolean up, Integer statusCode, long responseTimeMillis, String message, Instant checkedAt) {

    public static CheckRecordResponse from(CheckRecord record) {
        return new CheckRecordResponse(record.isUp(), record.getStatusCode(),
                record.getResponseTimeMillis(), record.getMessage(), record.getCheckedAt());
    }
}

// Copyright (c) 2026 Sanad Hamad. All rights reserved. See LICENSE.
