/*
 * What the two orbit views have in common. The picture of the orbit is drawn
 * in one of two ways: orbit.js uses real 3D (WebGL, through Three.js), and
 * orbit-flat.js draws the same scene on a plain canvas for browsers where
 * WebGL is switched off. Both share the layout of the planets, the words
 * drawn over the picture, and the full-screen button, which live here.
 */
import { el, icon, STATE_LABEL } from '/app.js';

export const COLOUR = { UP: '#7fd8a6', SLOW: '#f3cf7c', DOWN: '#f59089', UNKNOWN: '#9a97c0' };
export const CORE = '#f2b880';
export const FIRST_RING = 3.2;
export const RING_GAP = 1.35;
const MAX_RINGS = 5;

/**
 * Opens the best view this browser can draw: real 3D if possible, otherwise
 * the flat drawing. Returns null only when neither works.
 */
export async function openOrbit(container, options) {
    for (const file of ['/orbit.js', '/orbit-flat.js']) {
        try {
            const { createOrbit } = await import(file);
            return createOrbit(container, options);
        } catch (error) {
            // Not possible in this browser: clear what was started and try the next way.
            container.querySelectorAll('canvas, .orbit-tools, .orbit-caption, .orbit-info, .orbit-wire').forEach((node) => node.remove());
            container.querySelector('.orbit-labels').replaceChildren();
        }
    }
    container.append(el('div', { class: 'orbit-fallback' },
        'This browser cannot draw the orbit. Everything it shows is also in the cards and lists on this page.'));
    return null;
}

/**
 * Where each service goes: [{ service, radius, phase, speed }] and the number
 * of rings. Services checked most often get the inner, faster orbits.
 */
export function layout(services) {
    const ordered = services.slice().sort((a, b) => a.intervalSeconds - b.intervalSeconds || a.id - b.id);
    const rings = Math.min(ordered.length, MAX_RINGS);
    const perRing = rings ? Math.ceil(ordered.length / rings) : 1;
    const placed = ordered.map((service, index) => {
        const ring = Math.floor(index / perRing);
        const onThisRing = Math.min(perRing, ordered.length - ring * perRing);
        return { service, radius: FIRST_RING + ring * RING_GAP,
            phase: ((index % perRing) / onThisRing) * Math.PI * 2 + ring * 1.1, speed: 0.2 / (1 + ring * 0.5) };
    });
    return { rings, placed };
}

/**
 * Where a spark is at `progress` (0 to 1) of its trip. The request takes a
 * little under half the time and the response the rest. `along` is 0 at the
 * core and 1 at the service.
 */
export function sparkAt(progress, still) {
    const outward = progress < 0.45;
    return { outward, along: still ? 1 : outward ? progress / 0.45 : 1 - (progress - 0.45) / 0.55,
        opacity: Math.min(1, progress * 10, (1 - progress) * 7).toFixed(2) };
}

/** The words and buttons drawn over the picture. */
export function createOverlay(container) {
    const labels = container.querySelector('.orbit-labels');
    const caption = el('div', { class: 'orbit-caption' });
    const info = el('div', { class: 'orbit-info', hidden: true });
    const wire = el('div', { class: 'orbit-wire' }, 'Waiting for the next check…');
    const fullButton = el('button', { class: 'btn small', type: 'button' });
    container.append(el('div', { class: 'orbit-tools' }, fullButton), caption, info, wire);
    const coreLabel = el('span', { class: 'orbit-label core' }, 'This app');
    labels.append(coreLabel);

    // Full screen: the browser's own when it is allowed; otherwise the view
    // fills the window, which looks the same apart from the browser's bars.
    const isFull = () => document.fullscreenElement === container || container.classList.contains('max');
    const drawButton = () => fullButton.replaceChildren(icon(isFull() ? 'shrink' : 'expand'),
        isFull() ? 'Exit full screen' : 'Full screen');
    const leaveFill = () => {
        container.classList.remove('max');
        drawButton();
    };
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
            drawButton();
        }
    });
    document.addEventListener('fullscreenchange', drawButton);
    document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape' && container.classList.contains('max')) leaveFill();
    });
    drawButton();

    return {
        labels,
        coreLabel,
        setCaption: (text) => { caption.textContent = text; },
        /** A name tag for a planet; clicking it selects the service. */
        planetLabel: (onClick) => {
            const label = el('button', { type: 'button', onclick: onClick });
            labels.append(label);
            return label;
        },
        /** The small tag that rides with a spark, starting with the request. */
        requestLabel: (request) => {
            const label = el('span', { class: 'orbit-http' }, request + ' →');
            label.style.opacity = 0;
            labels.append(label);
            return label;
        },
        /** The response has set off: the tag and the line at the bottom now show it. */
        showResponse: (label, { ok, request, response, target }) => {
            label.textContent = '← ' + response;
            label.className = 'orbit-http ' + (ok ? 'ok' : 'bad');
            wire.replaceChildren(el('span', {}, request.replace(' ', ' ' + target.split('/')[0])), '  →  ',
                el('span', { class: ok ? 'tone-good' : 'tone-bad' }, response));
        },
        /** The selected service in words; shown only in full screen, where its card is out of sight. */
        showSelected: (planet) => {
            info.replaceChildren(...(planet
                ? [el('strong', {}, planet.name), el('span', { class: 'pill ' + planet.state }, STATE_LABEL[planet.state]),
                    el('span', {}, planet.detail || '')]
                : []));
            info.hidden = !planet;
        },
        place: (label, x, y, visible = true) => {
            label.style.display = visible ? '' : 'none';
            label.style.left = `${x}px`;
            label.style.top = `${y}px`;
        },
    };
}

// Copyright (c) 2026 Sanad Hamad. All rights reserved. See LICENSE.
