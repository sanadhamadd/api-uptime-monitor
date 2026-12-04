/*
 * The orbit for browsers where WebGL is switched off. It shows the same scene
 * as orbit.js (the core, the planets on their rings, and each check as an HTTP
 * request going out and a response coming back) but draws it on a plain canvas:
 * every point is turned and given depth with a few lines of arithmetic, then
 * painted back to front. It needs nothing but the browser itself.
 */
import { COLOUR, CORE, FIRST_RING, RING_GAP, layout, sparkAt, createOverlay } from '/orbit-ui.js';

const PLANET = 0.56;      // the size of a planet, in the same units as the rings

/** Mixes a "#rrggbb" colour with white (amount above 0) or black (below 0). */
function shade(hex, amount) {
    const target = amount > 0 ? 255 : 0;
    const part = (start) => Math.round(parseInt(hex.slice(start, start + 2), 16) * (1 - Math.abs(amount)) + target * Math.abs(amount));
    return `rgb(${part(1)}, ${part(3)}, ${part(5)})`;
}

const withAlpha = (hex, alpha) =>
    `rgba(${parseInt(hex.slice(1, 3), 16)}, ${parseInt(hex.slice(3, 5), 16)}, ${parseInt(hex.slice(5, 7), 16)}, ${alpha})`;

/** Creates the view inside `container`. Has the same methods as the 3D view. */
export function createOrbit(container, { onSelect = () => {} } = {}) {
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    if (!context) throw new Error('This browser cannot draw on a canvas');
    container.prepend(canvas);
    const overlay = createOverlay(container);

    const planets = new Map();   // service id -> planet
    let sparks = [];
    let nextSparkAt = 0;
    let selectedId = null;
    let ringCount = 0;
    let turn = 0;                // how far the view has been turned, in radians
    let tilt = 0.6;              // how far the viewer looks down on the rings
    let width = 600;
    let height = 400;
    let zoom = 30;               // pixels per unit at the centre of the scene

    const stars = Array.from({ length: 160 }, () => ({ x: Math.random(), y: Math.random(),
        size: 0.5 + Math.random() * 1.1, depth: 0.2 + Math.random() * 0.8 }));

    function resize() {
        width = container.clientWidth || 600;
        height = container.clientHeight || 400;
        const ratio = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = width * ratio;
        canvas.height = height * ratio;
        context.setTransform(ratio, 0, 0, ratio, 0, 0);
        const reach = FIRST_RING + Math.max(ringCount - 1, 0) * RING_GAP + 1.4;
        zoom = Math.min(width * 0.46 / reach, height * 0.44 / (reach * Math.sin(tilt) + 1));
    }

    /** Turns a point of the scene into a place on the canvas; `scale` shrinks things that are far away. */
    function project(x, y, z) {
        const turnedX = x * Math.cos(turn) + z * Math.sin(turn);
        const turnedZ = -x * Math.sin(turn) + z * Math.cos(turn);
        const reach = FIRST_RING + Math.max(ringCount - 1, 0) * RING_GAP + 1.4;
        const scale = zoom * (reach * 3.2) / (reach * 3.2 - turnedZ * Math.cos(tilt));
        return { x: width / 2 + turnedX * scale,
            y: height / 2 + (turnedZ * Math.sin(tilt) - y * Math.cos(tilt)) * scale, scale, near: turnedZ };
    }

    function glow(x, y, radius, colour, alpha) {
        const gradient = context.createRadialGradient(x, y, 0, x, y, radius);
        gradient.addColorStop(0, withAlpha(colour, alpha));
        gradient.addColorStop(1, withAlpha(colour, 0));
        context.fillStyle = gradient;
        context.beginPath();
        context.arc(x, y, radius, 0, Math.PI * 2);
        context.fill();
    }

    /** A ball lit from the upper left, which is what makes a flat circle look round. */
    function ball(x, y, radius, colour) {
        const gradient = context.createRadialGradient(x - radius * 0.35, y - radius * 0.4, radius * 0.1, x, y, radius);
        gradient.addColorStop(0, shade(colour, 0.55));
        gradient.addColorStop(0.55, colour);
        gradient.addColorStop(1, shade(colour, -0.45));
        context.fillStyle = gradient;
        context.beginPath();
        context.arc(x, y, radius, 0, Math.PI * 2);
        context.fill();
    }

    function paint(planet) {
        planet.label.className = 'orbit-label ' + planet.state + (planet.id === selectedId ? ' selected' : '');
    }

    function setServices(services) {
        const wanted = new Set(services.map((service) => service.id));
        for (const [id, planet] of planets) {
            if (!wanted.has(id)) {
                planet.label.remove();
                planets.delete(id);
            }
        }
        const { rings, placed } = layout(services);
        if (rings !== ringCount) {
            ringCount = rings;
            resize();
        }
        for (const { service, radius, phase, speed } of placed) {
            let planet = planets.get(service.id);
            if (!planet) {
                planet = { id: service.id, bump: 0, label: overlay.planetLabel(() => onSelect(service.id)) };
                planets.set(service.id, planet);
            }
            Object.assign(planet, { radius, phase, speed: still ? 0 : speed,
                name: service.name, state: service.state, detail: service.detail });
            planet.label.textContent = service.name;
            paint(planet);
        }
        if (selectedId !== null && !planets.has(selectedId)) selectedId = null;
        overlay.showSelected(planets.get(selectedId));
    }

    function pulse(id, exchange) {
        const planet = planets.get(id);
        if (!planet) return;
        const started = Math.max(performance.now(), nextSparkAt);
        nextSparkAt = started + 650;
        sparks.push({ planet, exchange, started, length: still ? 2200 : 3200, colour: '#ffffff',
            label: overlay.requestLabel(exchange.request) });
    }

    function select(id) {
        selectedId = id;
        planets.forEach(paint);
        overlay.showSelected(planets.get(id));
    }

    function frame(now) {
        const seconds = now / 1000;
        if (!dragging && !still) turn += 0.0009;
        context.clearRect(0, 0, width, height);

        // Stars drift a little when the view turns, the far ones less than the near ones.
        context.fillStyle = 'rgba(216, 211, 234, 0.7)';
        for (const star of stars) {
            const x = (((star.x + turn * 0.03 * star.depth) % 1) + 1) % 1;
            context.fillRect(x * width, star.y * height, star.size, star.size);
        }

        // The rings, each drawn as a closed line through points around the circle.
        context.strokeStyle = 'rgba(90, 90, 160, 0.6)';
        context.lineWidth = 1;
        for (let ring = 0; ring < ringCount; ring++) {
            const radius = FIRST_RING + ring * RING_GAP;
            context.beginPath();
            for (let step = 0; step <= 96; step++) {
                const angle = (step / 96) * Math.PI * 2;
                const point = project(Math.cos(angle) * radius, 0, Math.sin(angle) * radius);
                if (step === 0) context.moveTo(point.x, point.y);
                else context.lineTo(point.x, point.y);
            }
            context.stroke();
        }

        // Everything round is collected first, then painted from the farthest to the nearest.
        const things = [{ near: 0, draw: () => {
            const centre = project(0, 0, 0);
            glow(centre.x, centre.y, (4 + Math.sin(seconds * 1.4) * 0.3) * centre.scale, CORE, 0.5);
            ball(centre.x, centre.y, 0.95 * centre.scale, CORE);
            overlay.place(overlay.coreLabel, centre.x, centre.y);
        } }];

        for (const planet of planets.values()) {
            const angle = planet.phase + seconds * planet.speed;
            planet.x = Math.cos(angle) * planet.radius;
            planet.z = Math.sin(angle) * planet.radius;
            planet.bump = Math.max(0, planet.bump - 0.03);
            const at = project(planet.x, 0, planet.z);
            planet.screen = at;
            const colour = COLOUR[planet.state] || COLOUR.UNKNOWN;
            things.push({ near: at.near, draw: () => {
                const radius = PLANET * at.scale * (1 + planet.bump * 0.5);
                // A service that is down flickers, so it catches the eye.
                const flicker = planet.state === 'DOWN' && !still ? 0.5 + 0.35 * Math.sin(seconds * 7) : 0.38;
                glow(at.x, at.y, radius * 2.4, colour, flicker);
                ball(at.x, at.y, radius, colour);
                if (planet.id === selectedId) {
                    context.strokeStyle = CORE;
                    context.lineWidth = 2;
                    context.beginPath();
                    context.arc(at.x, at.y, radius * 1.75, 0, Math.PI * 2);
                    context.stroke();
                }
                overlay.place(planet.label, at.x, at.y);
            } });
        }

        sparks = sparks.filter((spark) => {
            const progress = (now - spark.started) / spark.length;
            if (progress < 0) return true;                        // waiting for its turn
            if (progress >= 1 || !planets.has(spark.planet.id)) {
                spark.label.remove();
                return false;
            }
            const { outward, along, opacity } = sparkAt(progress, still);
            if (!outward && !spark.answered) {
                spark.answered = true;                            // the response sets off
                spark.planet.bump = 1;
                spark.colour = spark.exchange.ok ? COLOUR.UP : COLOUR.DOWN;
                overlay.showResponse(spark.label, spark.exchange);
            }
            const at = project(spark.planet.x * along, 0, spark.planet.z * along);
            things.push({ near: at.near + 0.01, draw: () => {
                glow(at.x, at.y, 0.65 * at.scale, spark.colour, 0.9);
                ball(at.x, at.y, 0.13 * at.scale, spark.colour);
            } });
            overlay.place(spark.label, at.x, at.y);
            spark.label.style.opacity = opacity;
            return true;
        });

        things.sort((a, b) => a.near - b.near).forEach((thing) => thing.draw());
        requestAnimationFrame(frame);
    }

    // ---------- Turning the view and picking a planet ----------
    let dragging = false;
    let moved = 0;
    let lastX = 0;
    let lastY = 0;
    canvas.addEventListener('pointerdown', (event) => {
        dragging = true;
        moved = 0;
        lastX = event.clientX;
        lastY = event.clientY;
        canvas.setPointerCapture(event.pointerId);
    });
    canvas.addEventListener('pointermove', (event) => {
        if (!dragging) return;
        const dx = event.clientX - lastX;
        const dy = event.clientY - lastY;
        moved += Math.abs(dx) + Math.abs(dy);
        turn -= dx * 0.006;
        tilt = Math.min(1.35, Math.max(0.25, tilt + dy * 0.004));
        lastX = event.clientX;
        lastY = event.clientY;
        resize();
    });
    canvas.addEventListener('pointerup', (event) => {
        dragging = false;
        if (moved > 6) return;                      // that was a drag, not a click
        const box = canvas.getBoundingClientRect();
        const x = event.clientX - box.left;
        const y = event.clientY - box.top;
        // The nearest planet under the pointer wins.
        const hit = [...planets.values()]
            .filter((planet) => planet.screen && Math.hypot(planet.screen.x - x, planet.screen.y - y) < PLANET * planet.screen.scale * 1.3)
            .sort((a, b) => b.screen.near - a.screen.near)[0];
        if (hit) onSelect(hit.id);
    });
    canvas.addEventListener('pointercancel', () => { dragging = false; });

    new ResizeObserver(resize).observe(container);
    resize();
    requestAnimationFrame(frame);

    return { setServices, pulse, select, setCaption: overlay.setCaption, kind: 'flat' };
}

// Copyright (c) 2026 Sanad Hamad. All rights reserved. See LICENSE.
