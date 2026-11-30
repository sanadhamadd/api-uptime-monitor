package io.github.sanadhamadd.uptimemonitor.notify;

import io.github.sanadhamadd.uptimemonitor.monitor.StatusChange;

/**
 * Something that tells people when a monitor goes down or comes back up.
 *
 * The check service holds a list of notifiers and calls each one through this
 * interface. A new way of sending the news, such as e-mail, is a new class
 * that implements it; the check service does not change.
 */
public interface Notifier {

    void notify(StatusChange change);
}

// Copyright (c) 2026 Sanad Hamad. All rights reserved. See LICENSE.
