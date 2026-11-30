package io.github.sanadhamadd.uptimemonitor.monitor;

/** Whether a monitor's URL was up at its most recent check. */
public enum MonitorStatus {

    /** Not checked yet. */
    UNKNOWN,
    UP,
    DOWN;

    public static MonitorStatus of(boolean up) {
        return up ? UP : DOWN;
    }
}

// Copyright (c) 2026 Sanad Hamad. All rights reserved. See LICENSE.
