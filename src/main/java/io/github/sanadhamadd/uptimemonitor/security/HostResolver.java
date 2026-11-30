package io.github.sanadhamadd.uptimemonitor.security;

import java.net.InetAddress;
import java.net.UnknownHostException;

/**
 * Looks up the addresses of a host name. The application uses DNS; tests
 * replace it so they never need a network.
 */
@FunctionalInterface
public interface HostResolver {

    InetAddress[] resolve(String host) throws UnknownHostException;

    /** Asks the operating system, which uses DNS and the hosts file. */
    static HostResolver system() {
        return InetAddress::getAllByName;
    }
}

// Copyright (c) 2026 Sanad Hamad. All rights reserved. See LICENSE.
