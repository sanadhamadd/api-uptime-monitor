package io.github.sanadhamadd.uptimemonitor.pages;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.web.servlet.MockMvc;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.forwardedUrl;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Tests that every page of the browser application, and the files the pages use, are served. */
@SpringBootTest
@AutoConfigureMockMvc
class PageTests {

    @Autowired
    private MockMvc mockMvc;

    @ParameterizedTest
    @CsvSource({
            "/overview,     /overview.html, Overview",
            "/services,     /services.html, Services",
            "/services/3,   /service.html,  Service",
            "/rooms,        /rooms.html,    Rooms",
            "/rooms/1,      /room.html,     Room",
            "/alerts,       /alerts.html,   Alerts",
            "/history,      /history.html,  History",
            "/explorer,     /explorer.html, API explorer"})
    void eachAddressServesItsPage(String address, String file, String heading) throws Exception {
        mockMvc.perform(get(address))
                .andExpect(status().isOk())
                .andExpect(forwardedUrl(file));
        // Every page says what it is in a heading, before any script runs.
        mockMvc.perform(get(file))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("<h1")))
                .andExpect(content().string(containsString(">" + heading)));
    }

    @Test
    void aPageAddressWithAnIdThatIsNotANumberReturns400() throws Exception {
        mockMvc.perform(get("/services/abc")).andExpect(status().isBadRequest());
    }

    @Test
    void theSharedStylesAndScriptsAreServed() throws Exception {
        mockMvc.perform(get("/app.css")).andExpect(status().isOk());
        mockMvc.perform(get("/app.js"))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("/api/monitors")));
        mockMvc.perform(get("/orbit.js"))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("/webjars/three/build/three.module.js")));
    }

    @Test
    void theOrbitCanAlsoBeDrawnWithoutWebGl() throws Exception {
        // The flat drawing must not depend on the 3D library, or it could not replace it.
        mockMvc.perform(get("/orbit-flat.js"))
                .andExpect(status().isOk())
                .andExpect(content().string(not(containsString("webjars"))));
        // The shared code tries real 3D first and the flat drawing second.
        mockMvc.perform(get("/orbit-ui.js"))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("['/orbit.js', '/orbit-flat.js']")));
    }

    @Test
    void theThreeDimensionalLibraryIsServedByTheApplicationItself() throws Exception {
        // The address has no version number: the WebJars locator finds the version on the classpath.
        mockMvc.perform(get("/webjars/three/build/three.module.js")).andExpect(status().isOk());
        mockMvc.perform(get("/webjars/three/build/three.core.js")).andExpect(status().isOk());
    }

    @Test
    void theOldPageAddressesAreGone() throws Exception {
        mockMvc.perform(get("/dashboard")).andExpect(status().isNotFound());
        mockMvc.perform(get("/live")).andExpect(status().isNotFound());
    }
}

// Copyright (c) 2026 Sanad Hamad. All rights reserved. See LICENSE.
