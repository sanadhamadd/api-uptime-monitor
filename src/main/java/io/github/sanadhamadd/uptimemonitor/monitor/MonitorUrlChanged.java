package io.github.sanadhamadd.uptimemonitor.monitor;

/**
 * Published when a monitor gets a new URL. The checks of the old URL say
 * nothing about the new one, so the check history listens for this and starts
 * afresh. An event keeps the monitor package free of any knowledge of checks.
 */
public record MonitorUrlChanged(Long monitorId) {
}

// Copyright (c) 2026 Sanad Hamad. All rights reserved. See LICENSE.
