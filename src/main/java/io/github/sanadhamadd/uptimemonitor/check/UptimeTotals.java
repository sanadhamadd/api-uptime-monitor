package io.github.sanadhamadd.uptimemonitor.check;

/**
 * The raw figures the database adds up for one monitor's stored checks.
 *
 * @param checks                    how many checks are stored
 * @param upChecks                  how many of them were up
 * @param averageResponseTimeMillis the average response time of the checks that
 *                                  got an answer, or null when none did
 */
public record UptimeTotals(Long checks, Long upChecks, Double averageResponseTimeMillis) {
}

// Copyright (c) 2026 Sanad Hamad. All rights reserved. See LICENSE.
