package io.github.sanadhamadd.uptimemonitor.pages;

import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;

/**
 * Serves the pages of the browser application, one page per feature.
 *
 * GET /overview        is everything working, with the 3D view      200
 * GET /services        the monitored services: add, edit, delete   200
 * GET /services/{id}   one service in detail                       200
 * GET /rooms           groups of services                          200
 * GET /rooms/{id}      one room, with its 3D view                  200
 * GET /alerts          every time a service went down or came back 200
 * GET /history         every check                                 200
 * GET /explorer        send any request to the API                 200
 *
 * The pages are static files in src/main/resources/static. They hold no data:
 * their scripts call the /api endpoints over HTTP, exactly as curl would, so
 * they work with or without an API key. "forward:" serves a file without
 * changing the address in the browser.
 */
@Controller
public class PageController {

    @GetMapping("/overview")
    public String overview() {
        return "forward:/overview.html";
    }

    @GetMapping("/services")
    public String services() {
        return "forward:/services.html";
    }

    /** The page's script reads the id from the address and asks the API for that service. */
    @GetMapping("/services/{id}")
    public String service(@PathVariable Long id) {
        return "forward:/service.html";
    }

    @GetMapping("/rooms")
    public String rooms() {
        return "forward:/rooms.html";
    }

    @GetMapping("/rooms/{id}")
    public String room(@PathVariable Long id) {
        return "forward:/room.html";
    }

    @GetMapping("/alerts")
    public String alerts() {
        return "forward:/alerts.html";
    }

    @GetMapping("/history")
    public String history() {
        return "forward:/history.html";
    }

    @GetMapping("/explorer")
    public String explorer() {
        return "forward:/explorer.html";
    }
}

// Copyright (c) 2026 Sanad Hamad. All rights reserved. See LICENSE.
