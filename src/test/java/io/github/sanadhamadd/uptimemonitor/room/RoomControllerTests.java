package io.github.sanadhamadd.uptimemonitor.room;

import io.github.sanadhamadd.uptimemonitor.monitor.Monitor;
import io.github.sanadhamadd.uptimemonitor.monitor.MonitorRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

import java.util.List;

import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.hasSize;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
class RoomControllerTests {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private RoomRepository roomRepository;

    @Autowired
    private MonitorRepository monitorRepository;

    private Monitor shop;
    private Monitor blog;

    @BeforeEach
    void startWithTwoMonitorsAndNoRooms() {
        roomRepository.deleteAll();
        monitorRepository.deleteAll();
        shop = monitorRepository.save(new Monitor("Shop", "https://shop.example", 60));
        blog = monitorRepository.save(new Monitor("Blog", "https://blog.example", 60));
    }

    private static String body(String name, Object... monitorIds) {
        return "{\"name\": \"%s\", \"monitorIds\": %s}".formatted(name, List.of(monitorIds));
    }

    @Test
    void listIsEmptyWhenThereAreNoRooms() throws Exception {
        mockMvc.perform(get("/api/rooms"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(0)));
    }

    @Test
    void createStoresTheRoomAndReturns201() throws Exception {
        mockMvc.perform(post("/api/rooms")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body("  Web  ", blog.getId(), shop.getId(), shop.getId())))
                .andExpect(status().isCreated())
                .andExpect(header().exists("Location"))
                .andExpect(jsonPath("$.id").isNumber())
                .andExpect(jsonPath("$.name").value("Web"))
                // In id order, and a monitor named twice counts once.
                .andExpect(jsonPath("$.monitorIds", contains(shop.getId().intValue(), blog.getId().intValue())));

        assertEquals(1, roomRepository.count());
    }

    @Test
    void aRoomMayBeEmpty() throws Exception {
        mockMvc.perform(post("/api/rooms")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body("Empty")))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.monitorIds", hasSize(0)));
    }

    @Test
    void getReturnsTheRoom() throws Exception {
        Room room = roomRepository.save(new Room("Web", List.of(shop)));

        mockMvc.perform(get("/api/rooms/" + room.getId()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Web"))
                .andExpect(jsonPath("$.monitorIds", contains(shop.getId().intValue())));
    }

    @Test
    void anUnknownRoomReturns404() throws Exception {
        mockMvc.perform(get("/api/rooms/999"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.detail").value("No room exists with id 999"));
        mockMvc.perform(put("/api/rooms/999").contentType(MediaType.APPLICATION_JSON).content(body("Web")))
                .andExpect(status().isNotFound());
        mockMvc.perform(delete("/api/rooms/999"))
                .andExpect(status().isNotFound());
    }

    @Test
    void createReturns400AndNamesTheInvalidFields() throws Exception {
        mockMvc.perform(post("/api/rooms")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\": \"\", \"monitorIds\": null}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors.name").exists())
                .andExpect(jsonPath("$.errors.monitorIds").exists());

        assertEquals(0, roomRepository.count());
    }

    @Test
    void createReturns400ForAMonitorThatDoesNotExist() throws Exception {
        mockMvc.perform(post("/api/rooms")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body("Web", shop.getId(), 999)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value("No monitor exists with id 999"));

        assertEquals(0, roomRepository.count());
    }

    @Test
    void updateReplacesTheNameAndTheMonitors() throws Exception {
        Room room = roomRepository.save(new Room("Web", List.of(shop)));

        mockMvc.perform(put("/api/rooms/" + room.getId())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body("Writing", blog.getId())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Writing"))
                .andExpect(jsonPath("$.monitorIds", contains(blog.getId().intValue())));
    }

    @Test
    void deleteRemovesTheRoomButKeepsItsMonitors() throws Exception {
        Room room = roomRepository.save(new Room("Web", List.of(shop, blog)));

        mockMvc.perform(delete("/api/rooms/" + room.getId()))
                .andExpect(status().isNoContent());

        assertEquals(0, roomRepository.count());
        assertEquals(2, monitorRepository.count());
    }

    @Test
    void deletingAMonitorTakesItOutOfItsRooms() throws Exception {
        Room room = roomRepository.save(new Room("Web", List.of(shop, blog)));

        mockMvc.perform(delete("/api/monitors/" + shop.getId()))
                .andExpect(status().isNoContent());

        mockMvc.perform(get("/api/rooms/" + room.getId()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.monitorIds", contains(blog.getId().intValue())));
    }

    @Test
    void aMonitorCanBeInSeveralRooms() throws Exception {
        roomRepository.save(new Room("Web", List.of(shop)));
        roomRepository.save(new Room("Everything", List.of(shop, blog)));

        mockMvc.perform(get("/api/rooms"))
                .andExpect(jsonPath("$", hasSize(2)))
                .andExpect(jsonPath("$[0].monitorIds", hasSize(1)))
                .andExpect(jsonPath("$[1].monitorIds", hasSize(2)));
    }
}

// Copyright (c) 2026 Sanad Hamad. All rights reserved. See LICENSE.
