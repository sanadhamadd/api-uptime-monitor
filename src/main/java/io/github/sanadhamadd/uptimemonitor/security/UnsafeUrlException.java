package io.github.sanadhamadd.uptimemonitor.security;

/**
 * Thrown when a monitor URL breaks one of the rules in {@link UrlGuard}. The
 * message is safe to show to the client.
 */
public class UnsafeUrlException extends IllegalArgumentException {

    public UnsafeUrlException(String message) {
        super(message);
    }
}

// Copyright (c) 2026 Sanad Hamad. All rights reserved. See LICENSE.
