package io.github.sanadhamadd.uptimemonitor;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.ConfigurationPropertiesScan;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@ConfigurationPropertiesScan
@EnableScheduling
public class UptimeMonitorApplication {

    public static void main(String[] args) {
        SpringApplication.run(UptimeMonitorApplication.class, args);
    }

}

// Copyright (c) 2026 Sanad Hamad. All rights reserved. See LICENSE.
