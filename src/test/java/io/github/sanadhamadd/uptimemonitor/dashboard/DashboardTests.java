package io.github.sanadhamadd.uptimemonitor.dashboard;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.web.servlet.MockMvc;

import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.forwardedUrl;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Tests that the control room and the live monitor, and the files they use, are served. */
@SpringBootTest
@AutoConfigureMockMvc
class DashboardTests {

    @Autowired
    private MockMvc mockMvc;

    @Test
    void dashboardServesTheControlRoomPage() throws Exception {
        mockMvc.perform(get("/dashboard"))
                .andExpect(status().isOk())
                .andExpect(forwardedUrl("/dashboard.html"));
    }

    @Test
    void liveServesTheLiveMonitorPage() throws Exception {
        mockMvc.perform(get("/live"))
                .andExpect(status().isOk())
                .andExpect(forwardedUrl("/live.html"));
        mockMvc.perform(get("/live.html"))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("Live monitor")));
        mockMvc.perform(get("/live.js"))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("/api/monitors")));
        mockMvc.perform(get("/theme.css"))
                .andExpect(status().isOk());
    }

    @Test
    void thePageItsStylesAndItsScriptAreServed() throws Exception {
        mockMvc.perform(get("/dashboard.html"))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("Uptime Control Room")));
        mockMvc.perform(get("/dashboard.css"))
                .andExpect(status().isOk());
        mockMvc.perform(get("/dashboard.js"))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("/api/monitors")));
    }
}

// Copyright (c) 2026 Sanad Hamad. All rights reserved. See LICENSE.
