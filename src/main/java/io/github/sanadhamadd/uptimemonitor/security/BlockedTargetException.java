package io.github.sanadhamadd.uptimemonitor.security;

import java.net.UnknownHostException;

/**
 * Thrown when a host resolves to an address that checks may not call, such as
 * a loopback or private address.
 *
 * It extends UnknownHostException because the HTTP client asks for addresses
 * through a method that may only throw that type: to the client, a blocked
 * host is a host it cannot connect to.
 */
public class BlockedTargetException extends UnknownHostException {

    public BlockedTargetException(String message) {
        super(message);
    }
}

// Copyright (c) 2026 Sanad Hamad. All rights reserved. See LICENSE.
