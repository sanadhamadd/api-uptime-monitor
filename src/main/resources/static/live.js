'use strict';

/*
 * The live monitor: a wall display meant to stay open.
 *
 * Every few seconds it asks the REST API for every monitor, its recent checks
 * and its uptime, then updates the tiles in place, so nothing flickers.
 * New checks slide into the feed on the right. The tab's title and icon show
 * the overall state, so the page is useful even in a background tab.
 */

const REFRESH_MS = 3000;
const HISTORY = 30;
const SLOW_MS = 1000;
const RING = 2 * Math.PI * 26;   // circumference of the uptime ring

const tiles = new Map();         // monitor id -> { root, parts, monitor, data }
const seenChecks = new Set();
let firstLoad = true;
let refreshing = false;

const $ = (id) => document.getElementById(id);
const SVG = 'http://www.w3.org/2000/svg';

/** Builds an element; text is always added as text, never as HTML. */
function el(tag, props = {}, ...children) {
    const node = tag.startsWith('svg:') ? document.createElementNS(SVG, tag.slice(4)) : document.createElement(tag);
    for (const [name, value] of Object.entries(props)) {
        if (value === null || value === undefined) continue;
        if (name === 'class') node.setAttribute('class', value);
        else node.setAttribute(name, value);
    }
    for (const child of children.flat()) {
        if (child !== null && child !== undefined) node.append(child instanceof Node ? child : String(child));
    }
    return node;
}

const pad = (n) => String(n).padStart(2, '0');
const clock = (date) => `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;

function duration(seconds) {
    if (seconds < 60) return `${seconds} s`;
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes} min`;
    const hours = Math.floor(minutes / 60);
    return hours < 24 ? `${hours} h ${minutes % 60} min` : `${Math.floor(hours / 24)} d ${hours % 24} h`;
}

function host(url) {
    try {
        const parsed = new URL(url);
        return parsed.host + (parsed.pathname === '/' ? '' : parsed.pathname);
    } catch {
        return url;
    }
}

/** UP, SLOW, DOWN or UNKNOWN: the colour a monitor is shown in. */
function look(monitor, lastCheck) {
    if (monitor.status === 'UP' && lastCheck && lastCheck.responseTimeMillis > SLOW_MS) return 'SLOW';
    return monitor.status;
}

async function get(path) {
    const headers = {};
    const key = sessionStorage.getItem('uptime-api-key');
    if (key) headers['X-API-Key'] = key;
    try {
        const response = await fetch(path, { headers });
        return { ok: response.ok, status: response.status, data: response.ok ? await response.json() : null };
    } catch {
        return { ok: false, status: 0, data: null };
    }
}

// ---------- Tiles ----------

function createTile(monitor) {
    const parts = {
        name: el('div', { class: 'tile-name' }),
        host: el('div', { class: 'tile-host' }),
        state: el('span', { class: 'state' }),
        ringValue: el('svg:circle', { class: 'value', cx: '32', cy: '32', r: '26', 'stroke-dasharray': RING.toFixed(1),
            'stroke-dashoffset': RING.toFixed(1) }),
        ringText: el('svg:text', { x: '32', y: '36', 'text-anchor': 'middle' }, '–'),
        area: el('svg:polygon', { class: 'area' }),
        line: el('svg:polyline'),
        last: el('b'),
        average: el('b'),
        message: el('div', { class: 'message' }),
        tags: el('div', { class: 'tags' }),
        nextText: el('span'),
        since: el('span'),
        nextFill: el('div', { class: 'next-fill' }),
    };
    const root = el('article', { class: 'tile UNKNOWN' },
        el('div', { class: 'tile-head' }, el('div', {}, parts.name, parts.host), parts.state),
        el('div', { class: 'tile-body' },
            el('svg:svg', { class: 'ring', viewBox: '0 0 64 64', role: 'img', 'aria-label': 'Uptime' },
                el('svg:circle', { class: 'track', cx: '32', cy: '32', r: '26' }), parts.ringValue, parts.ringText),
            el('div', {},
                el('svg:svg', { class: 'spark', viewBox: '0 0 200 46', preserveAspectRatio: 'none', role: 'img',
                    'aria-label': 'Response times of the last checks' }, parts.area, parts.line),
                el('div', { class: 'spark-meta' },
                    el('span', {}, 'now ', parts.last),
                    el('span', {}, 'average ', parts.average)))),
        parts.message,
        parts.tags,
        el('div', { class: 'next' },
            el('div', { class: 'next-label' }, parts.since, parts.nextText),
            el('div', { class: 'next-track' }, parts.nextFill)));
    return { root, parts, monitor, data: null };
}

function updateTile(tile, monitor, data) {
    const { parts } = tile;
    const checks = data.checks;
    const lastCheck = checks[0] || null;
    const shown = look(monitor, lastCheck);
    const previous = tile.root.dataset.look;

    tile.monitor = monitor;
    tile.data = data;
    tile.root.className = 'tile ' + shown;
    tile.root.dataset.look = shown;
    if (previous && previous !== shown) {
        tile.root.classList.add('flash');
        setTimeout(() => tile.root.classList.remove('flash'), 400);
    }

    parts.name.textContent = monitor.name;
    parts.host.textContent = host(monitor.url);
    parts.state.textContent = shown === 'UNKNOWN' ? 'WAITING' : shown;

    const uptime = data.uptime;
    const percent = uptime && uptime.uptimePercent !== null ? uptime.uptimePercent : null;
    parts.ringValue.setAttribute('stroke-dashoffset', (RING * (1 - (percent || 0) / 100)).toFixed(1));
    parts.ringValue.setAttribute('class', 'value ' + (percent === null ? '' : percent >= 99 ? 'good' : percent >= 90 ? 'slow' : 'poor'));
    parts.ringText.textContent = percent === null ? '–' : (Number.isInteger(percent) ? percent : percent.toFixed(1)) + '%';

    drawSpark(parts, checks.slice().reverse());

    parts.last.textContent = lastCheck ? (lastCheck.statusCode === null ? 'no answer' : lastCheck.responseTimeMillis + ' ms') : '–';
    parts.last.className = !lastCheck ? '' : !lastCheck.up ? 'down' : lastCheck.responseTimeMillis > SLOW_MS ? 'slow' : '';
    parts.average.textContent = uptime && uptime.averageResponseTimeMillis !== null ? uptime.averageResponseTimeMillis + ' ms' : '–';
    parts.message.textContent = lastCheck ? lastCheck.message : 'Waiting for the first check…';

    parts.tags.replaceChildren(...[
        monitor.alertContact ? el('span', { class: 'tag contact' }, 'Alerts: ' + monitor.alertContact) : null,
        monitor.expectedKeyword ? el('span', { class: 'tag keyword' }, `Must contain "${monitor.expectedKeyword}"`) : null,
    ].filter(Boolean));
    tickTile(tile);
}

/** Draws the response times as a line; failed checks pull the line to the top in red. */
function drawSpark(parts, oldestFirst) {
    if (!oldestFirst.length) {
        parts.line.setAttribute('points', '');
        parts.area.setAttribute('points', '');
        return;
    }
    const times = oldestFirst.map((check) => (check.statusCode === null ? null : check.responseTimeMillis));
    const max = Math.max(50, ...times.filter((t) => t !== null)) * 1.15;
    const step = 200 / Math.max(HISTORY - 1, 1);
    const offset = (HISTORY - oldestFirst.length) * step;
    const points = oldestFirst.map((check, i) => {
        const value = times[i] === null || !check.up ? max : times[i];
        return `${(offset + i * step).toFixed(1)},${(44 - (value / max) * 40).toFixed(1)}`;
    });
    const latest = oldestFirst[oldestFirst.length - 1];
    const colour = !latest.up ? 'var(--down)' : latest.responseTimeMillis > SLOW_MS ? 'var(--slow)' : 'var(--up)';
    parts.line.setAttribute('points', points.join(' '));
    parts.line.setAttribute('stroke', colour);
    parts.area.setAttribute('points', `${offset.toFixed(1)},46 ${points.join(' ')} ${(offset + (oldestFirst.length - 1) * step).toFixed(1)},46`);
    parts.area.setAttribute('fill', colour);
}

/** Runs every second: the "down for" time and the bar counting down to the next check. */
function tickTile(tile) {
    const { parts, monitor, data } = tile;
    if (!data) return;
    const now = Date.now();
    const lastCheck = data.checks[0];
    if (monitor.statusChangedAt && monitor.status !== 'UNKNOWN') {
        const since = Math.max(0, Math.round((now - Date.parse(monitor.statusChangedAt)) / 1000));
        parts.since.textContent = `${monitor.status === 'DOWN' ? 'Down' : 'Up'} for ${duration(since)}`;
    } else {
        parts.since.textContent = 'Not checked yet';
    }
    if (lastCheck) {
        const interval = monitor.intervalSeconds * 1000;
        const left = Math.max(0, Date.parse(lastCheck.checkedAt) + interval - now);
        parts.nextText.textContent = left > 1000 ? `next check in ${Math.ceil(left / 1000)} s` : 'checking…';
        parts.nextFill.style.width = `${(100 * (1 - left / interval)).toFixed(1)}%`;
    } else {
        parts.nextText.textContent = 'first check soon';
        parts.nextFill.style.width = '0%';
    }
}

// ---------- Feed ----------

function feedItem(monitor, check, change, isNew) {
    const shown = !check.up ? 'down' : check.responseTimeMillis > SLOW_MS ? 'slow' : 'up';
    const result = check.statusCode === null ? 'no answer' : `${check.statusCode} · ${check.responseTimeMillis} ms`;
    const words = change === 'down' ? ' went DOWN' : change === 'up' ? ' is back UP' : '';
    return el('li', { class: [change ? 'change ' + change : '', isNew ? 'new' : ''].join(' ').trim() || null,
        title: check.message },
        el('time', { datetime: check.checkedAt }, clock(new Date(check.checkedAt))),
        el('i', { class: 'dot ' + shown }),
        el('div', { class: 'what' }, el('b', {}, monitor.name + words), ' ', el('span', {}, result)));
}

function updateFeed(entries) {
    const fresh = [];
    for (const { monitor, checks } of entries) {
        const oldestFirst = checks.slice().reverse();
        oldestFirst.forEach((check, i) => {
            const key = `${monitor.id}|${check.checkedAt}`;
            if (seenChecks.has(key)) return;
            seenChecks.add(key);
            const before = oldestFirst[i - 1];
            // With fewer checks than we asked for, the oldest one is the monitor's very first check.
            const firstEver = i === 0 && checks.length < HISTORY;
            const change = before ? (before.up !== check.up ? (check.up ? 'up' : 'down') : null)
                : firstEver && !check.up ? 'down' : null;
            fresh.push({ monitor, check, change });
        });
    }
    fresh.sort((a, b) => Date.parse(a.check.checkedAt) - Date.parse(b.check.checkedAt));
    const list = $('feed');
    const toShow = firstLoad ? fresh.slice(-25) : fresh;
    for (const item of toShow) list.prepend(feedItem(item.monitor, item.check, item.change, !firstLoad));
    if (!list.children.length) list.append(el('li', { class: 'placeholder muted' }, 'No checks yet.'));
    else list.querySelectorAll('.placeholder').forEach((node) => node.remove());
    while (list.children.length > 80) list.lastElementChild.remove();
}

// ---------- Overall state ----------

function updateSummary(states) {
    const count = (name) => states.filter((s) => s === name).length;
    const up = count('UP');
    const down = count('DOWN');
    const slow = count('SLOW');
    const unknown = count('UNKNOWN');
    for (const [id, value] of [['count-up', up], ['count-down', down], ['count-slow', slow], ['count-unknown', unknown]]) {
        $(id).textContent = value;
        $(id).parentElement.classList.toggle('zero', value === 0);
    }

    let text;
    let mood;
    if (!states.length) [text, mood] = ['No services yet. Add some in the control room.', 'unknown'];
    else if (down) [text, mood] = [`${down} of ${states.length} services down`, 'down'];
    else if (unknown === states.length) [text, mood] = ['Waiting for the first checks', 'unknown'];
    else {
        const checked = states.length - unknown;
        const all = checked === 1 ? 'The checked service is up' : `All ${checked} checked services are up`;
        [text, mood] = [slow ? `${all}, ${slow} slow` : all, 'up'];
    }
    $('summary').textContent = text;

    const pulse = $('pulse');
    pulse.className = 'pulse ' + mood;
    void pulse.offsetWidth;     // restart the ripple animation
    pulse.classList.add('beat');

    const downNames = [...tiles.values()].filter((t) => t.root.dataset.look === 'DOWN').map((t) => t.monitor.name);
    $('alarm').hidden = downNames.length === 0;
    $('alarm').textContent = downNames.length ? `DOWN: ${downNames.join(', ')}` : '';

    document.title = down ? `(${down} down) Live monitor` : slow ? `(${slow} slow) Live monitor` : 'All up · Live monitor';
    setFavicon(mood === 'down' ? '#e5484d' : slow ? '#e59500' : mood === 'up' ? '#13a150' : '#7b8794');
}

let faviconColour = null;
function setFavicon(colour) {
    if (colour === faviconColour) return;
    faviconColour = colour;
    const canvas = document.createElement('canvas');
    canvas.width = 32;
    canvas.height = 32;
    const context = canvas.getContext('2d');
    context.fillStyle = colour;
    context.beginPath();
    context.arc(16, 16, 13, 0, 2 * Math.PI);
    context.fill();
    $('favicon').href = canvas.toDataURL('image/png');
}

// ---------- Refresh ----------

async function refresh() {
    if (refreshing) return;
    refreshing = true;
    try {
        const list = await get('/api/monitors');
        if (!list.ok) {
            $('summary').textContent = list.status === 401
                ? 'This server needs an API key: enter it in the control room first.'
                : 'Cannot reach the application. Retrying…';
            setFavicon('#7b8794');
            return;
        }
        const monitors = list.data;
        const entries = await Promise.all(monitors.map(async (monitor) => {
            const [checks, uptime] = await Promise.all([
                get(`/api/monitors/${monitor.id}/checks?limit=${HISTORY}`),
                get(`/api/monitors/${monitor.id}/uptime`),
            ]);
            return { monitor, checks: checks.ok ? checks.data : [], uptime: uptime.ok ? uptime.data : null };
        }));

        const box = $('tiles');
        const ids = new Set(monitors.map((m) => m.id));
        for (const [id, tile] of tiles) {
            if (!ids.has(id)) {
                tile.root.remove();
                tiles.delete(id);
            }
        }
        box.querySelectorAll('.empty').forEach((node) => node.remove());
        for (const entry of entries) {
            let tile = tiles.get(entry.monitor.id);
            if (!tile) {
                tile = createTile(entry.monitor);
                tiles.set(entry.monitor.id, tile);
            }
            box.append(tile.root);      // keeps the order of the API, by id
            updateTile(tile, entry.monitor, entry);
        }
        if (!monitors.length) {
            box.append(el('div', { class: 'empty' }, 'Nothing to watch yet. ',
                el('a', { href: '/dashboard' }, 'Add a service in the control room'), '.'));
        }

        updateFeed(entries);
        updateSummary([...tiles.values()].map((t) => t.root.dataset.look));
        firstLoad = false;
    } finally {
        refreshing = false;
    }
}

function everySecond() {
    $('clock').textContent = clock(new Date());
    for (const tile of tiles.values()) tickTile(tile);
}

everySecond();
setInterval(everySecond, 1000);
refresh();
setInterval(refresh, REFRESH_MS);

// Copyright (c) 2026 Sanad Hamad. All rights reserved. See LICENSE.
