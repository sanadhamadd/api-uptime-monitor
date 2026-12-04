package io.github.sanadhamadd.uptimemonitor.dashboard;

import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;

/**
 * Serves the two browser pages built on the REST API.
 *
 * GET /dashboard   the control room: manage monitors and try every endpoint   200
 * GET /live        the live monitor: a wall display to keep open              200
 *
 * The pages are static files in src/main/resources/static. They hold no data:
 * their scripts call the /api endpoints over HTTP, exactly as curl would, so
 * they work with or without an API key.
 */
@Controller
public class DashboardController {

    @GetMapping("/dashboard")
    public String dashboard() {
        // "forward:" serves the static file without changing the address in the browser.
        return "forward:/dashboard.html";
    }

    @GetMapping("/live")
    public String live() {
        return "forward:/live.html";
    }
}

// Copyright (c) 2026 Sanad Hamad. All rights reserved. See LICENSE.
