/*
 * The 3D view: the application is the glowing core, and each service is a
 * planet circling it. Every real check is shown as what it is, an HTTP call:
 * a spark carries the request ("GET /hello") from the core out to the planet,
 * and comes back with the response ("200 OK · 22 ms"), green when the service
 * answered well and red when it did not.
 *
 * Services that are checked more often sit on closer, faster orbits.
 * Drawn with Three.js, which the application serves itself (see pom.xml).
 */
import * as THREE from '/webjars/three/build/three.module.js';
import { el, icon, STATE_LABEL } from '/app.js';

const COLOUR = { UP: 0x7fd8a6, SLOW: 0xf3cf7c, DOWN: 0xf59089, UNKNOWN: 0x9a97c0 };
const CORE = 0xf2b880;
const FIRST_RING = 3.2;
const RING_GAP = 1.35;
const MAX_RINGS = 5;

/** A soft round glow, drawn once on a canvas and reused for every glowing thing. */
function glowTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 128;
    const context = canvas.getContext('2d');
    const gradient = context.createRadialGradient(64, 64, 0, 64, 64, 64);
    gradient.addColorStop(0, 'rgba(255,255,255,1)');
    gradient.addColorStop(0.25, 'rgba(255,255,255,0.45)');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    context.fillStyle = gradient;
    context.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(canvas);
}

/**
 * Creates the view inside `container`, which must hold an element with the
 * class "orbit-labels". Throws when the browser cannot draw 3D, so the page
 * can show its own message instead.
 */
export function createOrbit(container, { onSelect = () => {} } = {}) {
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const labels = container.querySelector('.orbit-labels');
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    container.prepend(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 500);
    const world = new THREE.Group();     // everything that turns when the view is dragged
    world.rotation.x = 0.12;
    scene.add(world);
    scene.add(new THREE.AmbientLight(0xcfc6ff, 0.75));
    const sun = new THREE.DirectionalLight(0xfff1dd, 2.4);
    sun.position.set(6, 10, 8);
    scene.add(sun);

    const glow = glowTexture();
    const sprite = (colour, size, opacity) => {
        const material = new THREE.SpriteMaterial({ map: glow, color: colour, transparent: true, opacity,
            blending: THREE.AdditiveBlending, depthWrite: false });
        const node = new THREE.Sprite(material);
        node.scale.setScalar(size);
        return node;
    };

    // The core: this application, the client that sends every request.
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.95, 40, 28), new THREE.MeshStandardMaterial({
        color: CORE, emissive: CORE, emissiveIntensity: 0.7, roughness: 0.35 }));
    const coreGlow = sprite(CORE, 8, 0.8);
    world.add(core, coreGlow);
    const coreLabel = el('span', { class: 'orbit-label core' }, 'This app');
    labels.append(coreLabel);

    // Far-away stars, so turning the view has something to move against.
    const starPositions = [];
    for (let i = 0; i < 500; i++) {
        const direction = new THREE.Vector3().randomDirection().multiplyScalar(60 + Math.random() * 90);
        starPositions.push(direction.x, direction.y, direction.z);
    }
    const starGeometry = new THREE.BufferGeometry();
    starGeometry.setAttribute('position', new THREE.Float32BufferAttribute(starPositions, 3));
    scene.add(new THREE.Points(starGeometry,
        new THREE.PointsMaterial({ color: 0xd8d3ea, size: 0.5, transparent: true, opacity: 0.75, depthWrite: false })));

    // Words drawn over the picture: the full-screen button, a headline and the
    // selected service (both only in full screen), and the last HTTP exchange.
    const caption = el('div', { class: 'orbit-caption' });
    const info = el('div', { class: 'orbit-info' });
    const wire = el('div', { class: 'orbit-wire' }, 'Waiting for the next check…');
    const fullButton = el('button', { class: 'btn small', type: 'button' });
    container.append(el('div', { class: 'orbit-tools' }, fullButton), caption, info, wire);

    const rings = new THREE.Group();
    world.add(rings);
    const planetGeometry = new THREE.SphereGeometry(1, 32, 22);
    const haloGeometry = new THREE.TorusGeometry(1.75, 0.045, 8, 56);
    const sparkGeometry = new THREE.SphereGeometry(0.13, 12, 10);

    const planets = new Map();   // service id -> planet
    let sparks = [];
    let nextSparkAt = 0;         // sparks start one after another, never in a burst
    let selectedId = null;
    let ringCount = 0;

    function drawRings(count) {
        rings.clear();
        for (let ring = 0; ring < count; ring++) {
            const radius = FIRST_RING + ring * RING_GAP;
            const points = [];
            for (let step = 0; step <= 128; step++) {
                const angle = (step / 128) * Math.PI * 2;
                points.push(new THREE.Vector3(Math.cos(angle) * radius, 0, Math.sin(angle) * radius));
            }
            rings.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(points),
                new THREE.LineBasicMaterial({ color: 0x5a5aa0, transparent: true, opacity: 0.55 })));
        }
        ringCount = count;
        frameCamera();
    }

    function frameCamera() {
        const width = container.clientWidth || 600;
        const height = container.clientHeight || 400;
        const aspect = width / height;
        const reach = FIRST_RING + Math.max(ringCount - 1, 0) * RING_GAP + 1.6;
        const distance = (reach * 1.62) * Math.max(1, 1.25 / aspect);
        camera.aspect = aspect;
        camera.position.set(0, distance * 0.46, distance * 0.89);
        camera.lookAt(0, -0.4, 0);
        camera.updateProjectionMatrix();
        renderer.setSize(width, height, false);
    }

    function paint(planet) {
        const colour = COLOUR[planet.state] || COLOUR.UNKNOWN;
        planet.mesh.material.color.setHex(colour);
        planet.mesh.material.emissive.setHex(colour);
        planet.glow.material.color.setHex(colour);
        planet.halo.visible = planet.id === selectedId;
        planet.label.className = 'orbit-label ' + planet.state + (planet.id === selectedId ? ' selected' : '');
    }

    /** The selected service in words; shown only in full screen, where its card is out of sight. */
    function drawInfo() {
        const planet = planets.get(selectedId);
        info.replaceChildren(...(planet
            ? [el('strong', {}, planet.name), el('span', { class: 'pill ' + planet.state }, STATE_LABEL[planet.state]),
                el('span', {}, planet.detail || '')]
            : []));
        info.hidden = !planet;
    }

    /** Shows exactly these services: [{ id, name, state, intervalSeconds, detail }]. */
    function setServices(services) {
        const wanted = new Set(services.map((service) => service.id));
        for (const [id, planet] of planets) {
            if (!wanted.has(id)) {
                world.remove(planet.group);
                planet.label.remove();
                planets.delete(id);
            }
        }
        // Checked most often first, so those get the inner, faster orbits.
        const ordered = services.slice().sort((a, b) => a.intervalSeconds - b.intervalSeconds || a.id - b.id);
        const count = Math.min(ordered.length, MAX_RINGS);
        const perRing = count ? Math.ceil(ordered.length / count) : 1;
        if (count !== ringCount) drawRings(count);

        ordered.forEach((service, index) => {
            let planet = planets.get(service.id);
            if (!planet) {
                const mesh = new THREE.Mesh(planetGeometry, new THREE.MeshStandardMaterial({
                    roughness: 0.45, metalness: 0.05, emissiveIntensity: 0.3 }));
                mesh.userData.id = service.id;
                const halo = new THREE.Mesh(haloGeometry, new THREE.MeshBasicMaterial({ color: CORE }));
                const planetGlow = sprite(COLOUR.UNKNOWN, 2.6, 0.5);
                const group = new THREE.Group();
                group.add(mesh, planetGlow, halo);
                world.add(group);
                const label = el('button', { type: 'button', onclick: () => onSelect(service.id) });
                labels.append(label);
                planet = { id: service.id, group, mesh, glow: planetGlow, halo, label, bump: 0, size: 0.56 };
                planets.set(service.id, planet);
            }
            const ring = Math.floor(index / perRing);
            const onThisRing = Math.min(perRing, ordered.length - ring * perRing);
            planet.radius = FIRST_RING + ring * RING_GAP;
            planet.phase = ((index % perRing) / onThisRing) * Math.PI * 2 + ring * 1.1;
            planet.speed = still ? 0 : 0.2 / (1 + ring * 0.5);
            planet.name = service.name;
            planet.state = service.state;
            planet.detail = service.detail;
            planet.label.textContent = service.name;
            paint(planet);
        });
        if (selectedId !== null && !planets.has(selectedId)) selectedId = null;
        drawInfo();
    }

    /**
     * Shows one check as an HTTP call: `request` travels from the core to the
     * service, and `response` travels back. `ok` says how the check ended.
     */
    function pulse(id, { ok, request, response, target }) {
        const planet = planets.get(id);
        if (!planet) return;
        const mesh = new THREE.Mesh(sparkGeometry, new THREE.MeshBasicMaterial({ color: 0xffffff }));
        const trail = sprite(0xffffff, 1.3, 0.9);
        mesh.add(trail);
        mesh.visible = false;
        world.add(mesh);
        const label = el('span', { class: 'orbit-http' }, request + ' →');
        label.style.opacity = 0;
        labels.append(label);
        const started = Math.max(performance.now(), nextSparkAt);
        nextSparkAt = started + 650;
        sparks.push({ planet, mesh, trail, label, ok, request, response, target, started, length: still ? 2200 : 3200 });
    }

    function select(id) {
        selectedId = id;
        planets.forEach(paint);
        drawInfo();
    }

    const projected = new THREE.Vector3();
    function placeLabel(label, position) {
        projected.copy(position).project(camera);
        label.style.display = projected.z < 1 ? '' : 'none';
        label.style.left = `${(projected.x * 0.5 + 0.5) * container.clientWidth}px`;
        label.style.top = `${(-projected.y * 0.5 + 0.5) * container.clientHeight}px`;
    }

    const worldPosition = new THREE.Vector3();
    function frame(now) {
        const seconds = now / 1000;
        if (!dragging && !still) world.rotation.y += 0.0009;
        coreGlow.scale.setScalar(8 + Math.sin(seconds * 1.4) * 0.6);

        for (const planet of planets.values()) {
            const angle = planet.phase + seconds * planet.speed;
            planet.group.position.set(Math.cos(angle) * planet.radius, 0, Math.sin(angle) * planet.radius);
            planet.bump = Math.max(0, planet.bump - 0.03);
            planet.mesh.scale.setScalar(planet.size * (1 + planet.bump * 0.5));
            planet.halo.scale.setScalar(planet.size);
            planet.halo.lookAt(camera.position);
            // A service that is down flickers, so it catches the eye.
            const flicker = planet.state === 'DOWN' && !still ? 0.5 + 0.35 * Math.sin(seconds * 7) : 0.3;
            planet.mesh.material.emissiveIntensity = flicker + planet.bump * 0.6;
            planet.glow.material.opacity = planet.state === 'DOWN' ? flicker : 0.38;
            planet.group.getWorldPosition(worldPosition);
            placeLabel(planet.label, worldPosition);
        }
        core.getWorldPosition(worldPosition);
        placeLabel(coreLabel, worldPosition);

        sparks = sparks.filter((spark) => {
            const progress = (now - spark.started) / spark.length;
            if (progress < 0) return true;                        // waiting for its turn
            if (progress >= 1 || !planets.has(spark.planet.id)) {
                world.remove(spark.mesh);
                spark.label.remove();
                return false;
            }
            // The request takes a little under half the time; the response takes the rest.
            const outward = progress < 0.45;
            const along = still ? 1 : outward ? progress / 0.45 : 1 - (progress - 0.45) / 0.55;
            if (!outward && !spark.answered) {
                spark.answered = true;                            // the response sets off
                spark.planet.bump = 1;
                const colour = spark.ok ? COLOUR.UP : COLOUR.DOWN;
                spark.mesh.material.color.setHex(colour);
                spark.trail.material.color.setHex(colour);
                spark.label.textContent = '← ' + spark.response;
                spark.label.className = 'orbit-http ' + (spark.ok ? 'ok' : 'bad');
                wire.replaceChildren(el('span', {}, `${spark.request.replace(' ', ' ' + spark.target.split('/')[0])}`), '  →  ',
                    el('span', { class: spark.ok ? 'tone-good' : 'tone-bad' }, spark.response));
            }
            spark.mesh.visible = true;
            spark.mesh.position.copy(spark.planet.group.position).multiplyScalar(along);
            spark.mesh.getWorldPosition(worldPosition);
            placeLabel(spark.label, worldPosition);
            spark.label.style.opacity = Math.min(1, progress * 10, (1 - progress) * 7).toFixed(2);
            return true;
        });

        renderer.render(scene, camera);
        requestAnimationFrame(frame);
    }

    // ---------- Turning the view and picking a planet ----------
    let dragging = false;
    let moved = 0;
    let lastX = 0;
    let lastY = 0;
    const canvas = renderer.domElement;
    const raycaster = new THREE.Raycaster();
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
        world.rotation.y += dx * 0.006;
        world.rotation.x = Math.min(0.9, Math.max(-0.35, world.rotation.x + dy * 0.004));
        lastX = event.clientX;
        lastY = event.clientY;
    });
    canvas.addEventListener('pointerup', (event) => {
        dragging = false;
        if (moved > 6) return;                      // that was a drag, not a click
        const box = canvas.getBoundingClientRect();
        const point = new THREE.Vector2(((event.clientX - box.left) / box.width) * 2 - 1,
            -((event.clientY - box.top) / box.height) * 2 + 1);
        raycaster.setFromCamera(point, camera);
        const hit = raycaster.intersectObjects([...planets.values()].map((planet) => planet.mesh))[0];
        if (hit) onSelect(hit.object.userData.id);
    });
    canvas.addEventListener('pointercancel', () => { dragging = false; });

    // ---------- Full screen ----------
    // The browser's own full screen is used when it is allowed; otherwise the
    // view fills the window, which looks the same apart from the browser's bars.
    const isFull = () => document.fullscreenElement === container || container.classList.contains('max');
    function drawFullButton() {
        fullButton.replaceChildren(icon(isFull() ? 'shrink' : 'expand'), isFull() ? 'Exit full screen' : 'Full screen');
    }
    function leaveFill() {
        container.classList.remove('max');
        drawFullButton();
    }
    fullButton.addEventListener('click', async () => {
        if (document.fullscreenElement === container) {
            await document.exitFullscreen();
        } else if (container.classList.contains('max')) {
            leaveFill();
        } else {
            try {
                await container.requestFullscreen();
            } catch {
                container.classList.add('max');
            }
            drawFullButton();
        }
    });
    document.addEventListener('fullscreenchange', drawFullButton);
    document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape' && container.classList.contains('max')) leaveFill();
    });
    drawFullButton();

    new ResizeObserver(frameCamera).observe(container);
    frameCamera();
    requestAnimationFrame(frame);

    return {
        setServices,
        pulse,
        select,
        /** One line about all the services, shown as a headline in full screen. */
        setCaption: (text) => { caption.textContent = text; },
    };
}

// Copyright (c) 2026 Sanad Hamad. All rights reserved. See LICENSE.
