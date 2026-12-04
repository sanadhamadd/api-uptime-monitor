/*
 * Shared by every page of the browser application: the sidebar, calls to the
 * REST API, the plain-language wording, the service card and the alerts.
 *
 * No page keeps data of its own. Everything shown comes from the REST API
 * through fetch(), the browser's way of making an HTTP call.
 */

export const SLOW_MS = 1000;      // an answer slower than this counts as slow
export const HISTORY = 100;       // how many checks per service the pages ask for

// ---------- Building page content ----------

export const $ = (id) => document.getElementById(id);
const SVG = 'http://www.w3.org/2000/svg';

/** Builds an element. Text is always added as text, never as HTML, so data cannot inject markup. */
export function el(tag, props = {}, ...children) {
    const node = tag.startsWith('svg:') ? document.createElementNS(SVG, tag.slice(4)) : document.createElement(tag);
    for (const [name, value] of Object.entries(props || {})) {
        if (value === null || value === undefined || value === false) continue;
        if (name.startsWith('on')) node.addEventListener(name.slice(2), value);
        else node.setAttribute(name, value === true ? '' : value);
    }
    for (const child of children.flat(Infinity)) {
        if (child !== null && child !== undefined && child !== false) {
            node.append(child instanceof Node ? child : String(child));
        }
    }
    return node;
}

const ICONS = {
    home: ['M3 11l9-8 9 8', 'M5 10v10h14V10', 'M10 20v-6h4v6'],
    list: ['M9 6h11', 'M9 12h11', 'M9 18h11', 'M4 6h.01', 'M4 12h.01', 'M4 18h.01'],
    orbit: ['M9 12a3 3 0 1 0 6 0a3 3 0 1 0 -6 0', 'M3 12a9 4 0 1 0 18 0a9 4 0 1 0 -18 0'],
    bell: ['M6 9a6 6 0 0 1 12 0c0 6 2 7 2 7H4s2-1 2-7', 'M10 20a2 2 0 0 0 4 0'],
    clock: ['M12 7v5l3 2', 'M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0'],
    send: ['M4 12l16-8-6 16-3-7-7-1z'],
    globe: ['M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0', 'M3 12h18', 'M12 3c3 3 3 15 0 18', 'M12 3c-3 3-3 15 0 18'],
    check: ['M5 12l5 5 9-10'],
    alert: ['M12 4l9 16H3z', 'M12 10v4', 'M12 17h.01'],
    user: ['M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z', 'M4 21a8 8 0 0 1 16 0'],
    wait: ['M12 3v3', 'M12 18v3', 'M3 12h3', 'M18 12h3', 'M5.6 5.6l2.1 2.1', 'M16.3 16.3l2.1 2.1'],
    back: ['M15 5l-7 7 7 7'],
    panel: ['M4 5h16v14H4z', 'M9.5 5v14'],
    expand: ['M4 9V4h5', 'M20 9V4h-5', 'M4 15v5h5', 'M20 15v5h-5'],
    shrink: ['M9 4v5H4', 'M15 4v5h5', 'M9 20v-5H4', 'M15 20v-5h5'],
};

export function icon(name) {
    return el('svg:svg', { class: 'icon', viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
        'stroke-width': '1.8', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' },
        ICONS[name].map((d) => el('svg:path', { d })));
}

// ---------- Words for times ----------

export function duration(seconds) {
    if (seconds < 60) return `${seconds} s`;
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes} min`;
    const hours = Math.floor(minutes / 60);
    return hours < 24 ? `${hours} h ${minutes % 60} min` : `${Math.floor(hours / 24)} d ${hours % 24} h`;
}

const secondsSince = (iso) => Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 1000));
export const ago = (iso) => (iso ? `${duration(secondsSince(iso))} ago` : 'never');

/** "every 15 seconds", "every minute", "every 2 hours". */
export function every(seconds) {
    const say = (n, unit) => (n === 1 ? `every ${unit}` : `every ${n} ${unit}s`);
    if (seconds % 3600 === 0) return say(seconds / 3600, 'hour');
    if (seconds % 60 === 0) return say(seconds / 60, 'minute');
    return say(seconds, 'second');
}

const pad = (n) => String(n).padStart(2, '0');
export const clockTime = (iso) => {
    const d = new Date(iso);
    return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
};
export const dateTime = (iso) => (iso ? new Date(iso).toLocaleString() : '–');

export function host(url) {
    try {
        const parsed = new URL(url);
        return parsed.host + (parsed.pathname === '/' ? '' : parsed.pathname) + parsed.search;
    } catch {
        return url;
    }
}

/**
 * A piece of text about time that keeps itself up to date, such as "5 s ago".
 * One timer, started below, rewrites every such piece once a second.
 */
export function ticking(kind, at, intervalSeconds) {
    const node = el('span', { 'data-tick': kind, 'data-at': at, 'data-interval': intervalSeconds });
    tick(node);
    return node;
}

function tick(node) {
    const at = node.dataset.at;
    if (node.dataset.tick === 'ago') {
        node.textContent = ago(at);
    } else if (node.dataset.tick === 'for') {
        node.textContent = duration(secondsSince(at));
    } else if (node.dataset.tick === 'next') {
        const left = Math.ceil((Date.parse(at) + Number(node.dataset.interval) * 1000 - Date.now()) / 1000);
        node.textContent = left > 0 ? `next check in ${duration(left)}` : 'checking now';
    }
}
setInterval(() => document.querySelectorAll('[data-tick]').forEach(tick), 1000);

// ---------- Messages ----------

let toastTimer;
export function toast(message, bad = false) {
    let box = $('toast');
    if (!box) {
        box = el('div', { id: 'toast', class: 'toast', role: 'status' });
        document.body.append(box);
    }
    box.textContent = message;
    box.className = 'toast' + (bad ? ' bad' : '');
    box.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { box.hidden = true; }, 5000);
}

// ---------- Calling the API ----------

const KEY = 'uptime-api-key';
const CALLS = 'uptime-calls';
let callLog = readJson(sessionStorage, CALLS, []);
let saveTimer;
let keyWarningShown = false;

function readJson(store, name, fallback) {
    try {
        return JSON.parse(store.getItem(name)) ?? fallback;
    } catch {
        return fallback;
    }
}

/** Every call this browser tab has made to the API, newest first, across all pages. */
export const calls = () => callLog;

function record(call) {
    callLog.unshift(call);
    // Keep the list short, dropping automatic refreshes before the calls a person made.
    while (callLog.length > 100) {
        const oldestAutomatic = callLog.map((c) => c.automatic).lastIndexOf(true);
        callLog.splice(oldestAutomatic >= 0 ? oldestAutomatic : callLog.length - 1, 1);
    }
    clearTimeout(saveTimer);
    saveTimer = setTimeout(saveCalls, 400);
    window.dispatchEvent(new CustomEvent('uptime-call', { detail: call }));
}

function saveCalls() {
    try {
        sessionStorage.setItem(CALLS, JSON.stringify(callLog));
    } catch {
        // Storage is full or switched off: the list still works for this page.
    }
}
window.addEventListener('pagehide', saveCalls);

/**
 * Sends one HTTP call to this application and records it for the API explorer.
 * Returns { ok, status, data, text, contentType }; it never throws.
 */
export async function api(method, path, body, { automatic = false } = {}) {
    const headers = {};
    const key = sessionStorage.getItem(KEY);
    if (key) headers['X-API-Key'] = key;
    let payload;
    if (body !== undefined && body !== '') {
        headers['Content-Type'] = 'application/json';
        payload = typeof body === 'string' ? body : JSON.stringify(body);
    }

    const started = performance.now();
    let status = 0;
    let text = '';
    let contentType = '';
    try {
        const response = await fetch(path, { method, headers, body: payload });
        status = response.status;
        contentType = response.headers.get('Content-Type') || '';
        text = await response.text();
    } catch (error) {
        text = 'The request did not reach the server: ' + error.message;
    }
    let data = null;
    try {
        data = text ? JSON.parse(text) : null;
    } catch {
        data = null;
    }

    record({ method, path, status, ms: Math.round(performance.now() - started), request: payload,
        response: text.slice(0, automatic ? 400 : 4000), automatic, at: Date.now() });
    if (status === 401 && !keyWarningShown) {
        keyWarningShown = true;
        toast('This server needs an API key. Open "API key" at the bottom of the sidebar.', true);
        const details = document.querySelector('.key');
        if (details) details.open = true;
    }
    return { ok: status >= 200 && status < 300, status, data, text, contentType };
}

/** Every service with its recent checks and its uptime figures, in three kinds of call. */
export async function loadAll(limit = 30) {
    const list = await api('GET', '/api/monitors', undefined, { automatic: true });
    if (!list.ok) {
        return { ok: false, status: list.status, monitors: [], data: new Map(), limit };
    }
    const entries = await Promise.all(list.data.map(async (monitor) => {
        const [checks, uptime] = await Promise.all([
            api('GET', `/api/monitors/${monitor.id}/checks?limit=${limit}`, undefined, { automatic: true }),
            api('GET', `/api/monitors/${monitor.id}/uptime`, undefined, { automatic: true }),
        ]);
        return [monitor.id, { checks: checks.ok ? checks.data : [], uptime: uptime.ok ? uptime.data : null }];
    }));
    return { ok: true, status: 200, monitors: list.data, data: new Map(entries), limit };
}

/** Runs a page's refresh now and then every few seconds, never two at once. Returns a "refresh now". */
export function poll(refresh, milliseconds = 4000) {
    let busy = false;
    const run = async () => {
        if (busy) return;
        busy = true;
        try {
            await refresh();
        } finally {
            busy = false;
        }
    };
    run();
    setInterval(run, milliseconds);
    return run;
}

// ---------- Plain language ----------

/** UP, SLOW, DOWN or UNKNOWN: how a service is shown. */
export function stateOf(monitor, lastCheck) {
    if (monitor.status === 'UP' && lastCheck && lastCheck.responseTimeMillis > SLOW_MS) return 'SLOW';
    return monitor.status;
}

export const STATE_LABEL = { UP: 'Working', SLOW: 'Working, but slow', DOWN: 'Down', UNKNOWN: 'Not checked yet' };

/** "Fast", "Okay" or "Slow" for a response time. */
export function speedOf(milliseconds) {
    if (milliseconds <= 300) return { word: 'Fast', tone: 'tone-good' };
    if (milliseconds <= SLOW_MS) return { word: 'Okay', tone: '' };
    return { word: 'Slow', tone: 'tone-slow' };
}

/** What one check found, as a sentence anyone can read. */
export function plainResult(check) {
    const keyword = (/'(.*)'$/.exec(check.message || '') || [])[1];
    const code = check.statusCode;
    if (check.up) {
        return keyword ? `The page loads and shows “${keyword}”` : 'The page loads correctly';
    }
    if (code === null || code === undefined) {
        if (/timed out/.test(check.message)) return 'It did not answer in time';
        if (/connection failed/.test(check.message)) return 'We could not reach it';
        if (/blocked target/.test(check.message)) return 'This address is not allowed to be checked';
        if (/invalid URL/.test(check.message)) return 'The address is not a valid web address';
        return 'It did not answer';
    }
    if (code >= 200 && code < 300) return `The page loads, but “${keyword || 'the expected text'}” is not on it`;
    if (code === 404) return 'The page cannot be found (error 404)';
    if (code === 401 || code === 403) return `It asks for a login (error ${code})`;
    if (code >= 300 && code < 400) return `It sends visitors to another address (code ${code})`;
    if (code >= 500) return `The site reports a problem on its side (error ${code})`;
    return `It refused the request (error ${code})`;
}

const REASON = { 200: 'OK', 201: 'Created', 204: 'No Content', 301: 'Moved Permanently', 302: 'Found', 304: 'Not Modified',
    400: 'Bad Request', 401: 'Unauthorized', 403: 'Forbidden', 404: 'Not Found', 405: 'Method Not Allowed',
    429: 'Too Many Requests', 500: 'Internal Server Error', 502: 'Bad Gateway', 503: 'Service Unavailable', 504: 'Gateway Timeout' };

/**
 * One check as the HTTP exchange it was: the request the application sent and
 * the response it got, for example "GET /hello" and "200 OK · 22 ms".
 */
export function httpExchange(monitor, check) {
    let path = '/';
    try {
        const address = new URL(monitor.url);
        path = address.pathname + address.search;
    } catch {
        // An address that cannot be parsed is shown as "/".
    }
    const answered = check.statusCode !== null && check.statusCode !== undefined;
    return { ok: check.up, request: `GET ${path}`, target: host(monitor.url),
        response: answered
            ? `${check.statusCode} ${REASON[check.statusCode] || ''}`.trim() + ` · ${check.responseTimeMillis} ms`
            : 'no answer' };
}

/** What the application does for a service, in one sentence. */
export function howChecked(monitor) {
    const what = monitor.expectedKeyword
        ? `make sure the page loads and shows “${monitor.expectedKeyword}”`
        : 'make sure the page loads';
    return `We open this address ${every(monitor.intervalSeconds)} and ${what}.`;
}

export const pill = (state) => el('span', { class: 'pill ' + state }, STATE_LABEL[state]);

/** The last 30 checks as small bars, oldest on the left. */
export function strip(checks) {
    const bars = el('div', { class: 'strip', role: 'img', 'aria-label': 'The last 30 checks, oldest on the left' });
    const recent = checks.slice(0, 30).reverse();
    for (let i = recent.length; i < 30; i++) bars.append(el('i'));
    for (const check of recent) {
        const kind = !check.up ? 'down' : check.responseTimeMillis > SLOW_MS ? 'slow' : 'up';
        bars.append(el('i', { class: kind, title: `${dateTime(check.checkedAt)}: ${plainResult(check)}` }));
    }
    return bars;
}

const openDetails = new Set();    // which cards have "Technical details" open, kept across refreshes

/**
 * One service as a card in plain language. The technical facts (status code,
 * the server's own message) are one click away under "Technical details".
 */
export function serviceCard(monitor, entry = {}, actions = []) {
    const checks = entry.checks || [];
    const uptime = entry.uptime;
    const last = checks[0] || (uptime && uptime.lastCheck) || null;
    const state = stateOf(monitor, last);
    const answered = last && last.statusCode !== null && last.statusCode !== undefined;
    const speed = answered ? speedOf(last.responseTimeMillis) : null;
    const percent = uptime && uptime.uptimePercent !== null ? uptime.uptimePercent : null;
    const percentTone = percent === null ? '' : percent >= 99 ? 'tone-good' : percent >= 90 ? 'tone-slow' : 'tone-bad';

    const result = last
        ? el('li', { class: last.up ? 'good' : 'bad' }, icon(last.up ? 'check' : 'alert'), el('span', {}, plainResult(last)))
        : el('li', {}, icon('wait'), el('span', {}, 'Waiting for its first check'));
    const since = monitor.statusChangedAt && monitor.status !== 'UNKNOWN'
        ? el('li', {}, icon('clock'), el('span', {}, `${monitor.status === 'DOWN' ? 'Down' : 'Working'} for `,
            ticking('for', monitor.statusChangedAt), last ? [' · checked ', ticking('ago', last.checkedAt)] : null))
        : null;
    const next = last
        ? el('li', {}, icon('orbit'), el('span', {}, `Checked ${every(monitor.intervalSeconds)} · `,
            ticking('next', last.checkedAt, monitor.intervalSeconds)))
        : null;
    const contact = el('li', {}, icon('user'), el('span', {},
        monitor.alertContact ? `If it breaks, we tell ${monitor.alertContact}` : 'Nobody is named to hear if it breaks'));

    const key = String(monitor.id);
    const tech = el('details', { class: 'tech', open: openDetails.has(key),
        ontoggle: (event) => (event.target.open ? openDetails.add(key) : openDetails.delete(key)) },
        el('summary', {}, 'Technical details'),
        el('dl', {},
            el('dt', {}, 'Address'), el('dd', {}, monitor.url),
            el('dt', {}, 'Status code'), el('dd', {}, last ? (answered ? last.statusCode : 'no answer') : '–'),
            el('dt', {}, 'Response time'), el('dd', {}, last ? `${last.responseTimeMillis} ms` : '–'),
            el('dt', {}, 'Server message'), el('dd', {}, last ? last.message : '–'),
            el('dt', {}, 'Must contain'), el('dd', {}, monitor.expectedKeyword || '(nothing: status code only)'),
            el('dt', {}, 'Interval'), el('dd', {}, `${monitor.intervalSeconds} s`),
            el('dt', {}, 'Monitor id'), el('dd', {}, monitor.id)));

    return el('article', { class: 'service ' + state, 'data-id': monitor.id },
        el('div', { class: 'service-head' },
            el('div', {},
                el('h3', {}, el('a', { href: `/services/${monitor.id}` }, monitor.name)),
                el('div', { class: 'address' }, host(monitor.url))),
            pill(state)),
        el('div', { class: 'facts' },
            el('div', { class: 'fact' }, el('span', {}, 'Online'),
                el('strong', { class: percentTone }, percent === null ? '–' : `${percent}%`),
                percent === null ? null : el('em', {}, 'of the time')),
            el('div', { class: 'fact' }, el('span', {}, 'Speed'),
                el('strong', { class: speed ? speed.tone : '' }, speed ? speed.word : last ? 'No answer' : '–'),
                speed ? el('em', {}, `${last.responseTimeMillis} ms`) : null)),
        el('ul', { class: 'plain' }, result, since, next, contact),
        strip(checks),
        el('div', { class: 'strip-caption' }, el('span', {}, 'Last 30 checks'), el('span', {}, 'newest on the right')),
        tech,
        actions.length ? el('div', { class: 'actions' }, actions) : null);
}

// ---------- Alerts ----------

/** Every change between working and down in each service's recent checks, newest first. */
export function computeAlerts({ monitors, data, limit }) {
    const alerts = [];
    for (const monitor of monitors) {
        const checks = (data.get(monitor.id) || {}).checks || [];
        const oldestFirst = checks.slice().reverse();
        let previous = null;
        oldestFirst.forEach((check, index) => {
            // With fewer checks than were asked for, the oldest one is the service's very first check.
            const firstEver = index === 0 && checks.length < limit;
            const changed = previous === null ? firstEver && !check.up : previous !== check.up;
            if (changed) {
                alerts.push({ key: `${monitor.id}|${check.checkedAt}`, monitor, down: !check.up, at: check.checkedAt, check });
            }
            previous = check.up;
        });
    }
    return alerts.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
}

export const soundOn = () => localStorage.getItem('uptime-sound') === '1';
export const desktopOn = () => 'Notification' in window && Notification.permission === 'granted'
    && localStorage.getItem('uptime-desktop') === '1';

let audio;
/** A short, soft sound made in the browser: falling notes for "down", rising notes for "back". */
export function playCue(kind) {
    try {
        audio = audio || new (window.AudioContext || window.webkitAudioContext)();
        if (audio.state === 'suspended') audio.resume();
        const notes = kind === 'down' ? [523.25, 392.0] : [392.0, 523.25, 659.25];
        notes.forEach((frequency, index) => {
            const oscillator = audio.createOscillator();
            const gain = audio.createGain();
            const start = audio.currentTime + index * 0.17;
            oscillator.type = 'sine';
            oscillator.frequency.value = frequency;
            gain.gain.setValueAtTime(0.0001, start);
            gain.gain.exponentialRampToValueAtTime(0.14, start + 0.03);
            gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.55);
            oscillator.connect(gain).connect(audio.destination);
            oscillator.start(start);
            oscillator.stop(start + 0.6);
        });
    } catch {
        // No sound available: the alert is still shown.
    }
}

/** Shows alerts that are new since the last look, on whichever page is open. */
function announce(alerts) {
    const seen = readJson(sessionStorage, 'uptime-seen', null);
    const keys = alerts.map((alert) => alert.key);
    if (seen !== null) {
        const known = new Set(seen);
        for (const alert of alerts.filter((a) => !known.has(a.key)).reverse()) {
            const text = `${alert.monitor.name} ${alert.down ? 'is down' : 'is working again'}: ${plainResult(alert.check)}`;
            toast(text, alert.down);
            if (soundOn()) playCue(alert.down ? 'down' : 'up');
            if (desktopOn()) {
                new Notification(alert.down ? 'A service is down' : 'A service is working again', {
                    body: alert.monitor.alertContact ? `${text}\nAlert for ${alert.monitor.alertContact}` : text,
                });
            }
        }
    }
    try {
        sessionStorage.setItem('uptime-seen', JSON.stringify([...new Set([...keys, ...(seen || [])])].slice(0, 400)));
    } catch {
        // Without storage, alerts are simply announced again on the next page.
    }
}

// ---------- The frame around every page ----------

const NAV = [
    ['overview', '/overview', 'Overview', 'home'],
    ['services', '/services', 'Services', 'list'],
    ['rooms', '/rooms', 'Rooms', 'orbit'],
    ['alerts', '/alerts', 'Alerts', 'bell'],
    ['history', '/history', 'History', 'clock'],
    ['explorer', '/explorer', 'API explorer', 'send'],
];
const baseTitle = document.title;

/** Draws the sidebar and marks the page that is open. Every page calls this first. */
export function mountShell() {
    const page = document.body.dataset.page;
    const keyInput = el('input', { id: 'api-key', type: 'password', autocomplete: 'off',
        placeholder: 'Only if the server needs one', 'aria-label': 'API key' });
    keyInput.value = sessionStorage.getItem(KEY) || '';
    keyInput.addEventListener('change', () => {
        sessionStorage.setItem(KEY, keyInput.value.trim());
        keyWarningShown = false;
        window.location.reload();
    });
    // The sidebar can be shortened to a rail of icons and widened again; the choice is remembered.
    const root = document.documentElement;
    const toggle = el('button', { class: 'side-toggle', type: 'button' }, icon('panel'));
    const nameToggle = () => {
        const text = root.classList.contains('side-collapsed') ? 'Widen the sidebar' : 'Shorten the sidebar';
        toggle.title = text;
        toggle.setAttribute('aria-label', text);
    };
    toggle.addEventListener('click', () => {
        const collapsed = root.classList.toggle('side-collapsed');
        localStorage.setItem('uptime-side', collapsed ? 'collapsed' : 'wide');
        nameToggle();
    });
    nameToggle();

    const text = (words) => el('span', { class: 'side-text' }, words);
    $('sidebar').replaceChildren(
        el('div', { class: 'side-top' },
            el('a', { class: 'brand', href: '/overview', title: 'Uptime Monitor' }, el('span', { class: 'brand-mark' }), text('Uptime Monitor')),
            toggle),
        el('nav', { 'aria-label': 'Pages' }, NAV.map(([name, href, label, symbol]) =>
            el('a', { href, title: label, class: name === page ? 'here' : null, 'aria-current': name === page ? 'page' : null },
                icon(symbol), text(label)))),
        el('div', { class: 'side-foot' },
            el('a', { class: 'side-link', href: '/', title: 'Public status page' }, icon('globe'), text('Public status page')),
            el('div', { class: 'conn', id: 'conn' }, el('span', { class: 'conn-dot' }), el('span', { id: 'conn-text', class: 'side-text' }, 'Connecting…')),
            el('details', { class: 'key' }, el('summary', {}, 'API key'), keyInput)));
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
    let link = document.querySelector('link[rel="icon"]');
    if (!link) {
        link = el('link', { rel: 'icon' });
        document.head.append(link);
    }
    link.href = canvas.toDataURL('image/png');
}

/**
 * Called by every page after it has loaded the services: updates the sidebar's
 * connection line, the browser tab's title and icon, and announces new alerts.
 * Returns how many services are in each state.
 */
export function afterLoad(result) {
    const conn = $('conn');
    if (!result.ok) {
        conn.classList.add('offline');
        $('conn-text').textContent = result.status === 401 ? 'API key needed' : 'Cannot reach the app';
        setFavicon('#9a97c0');
        return { UP: 0, SLOW: 0, DOWN: 0, UNKNOWN: 0, total: 0 };
    }
    conn.classList.remove('offline');
    $('conn-text').textContent = 'Live · ' + clockTime(new Date().toISOString());

    const counts = { UP: 0, SLOW: 0, DOWN: 0, UNKNOWN: 0, total: result.monitors.length };
    for (const monitor of result.monitors) {
        counts[stateOf(monitor, ((result.data.get(monitor.id) || {}).checks || [])[0])]++;
    }
    document.title = counts.DOWN ? `(${counts.DOWN} down) ${baseTitle}` : baseTitle;
    setFavicon(counts.DOWN ? '#f59089' : counts.SLOW ? '#f3cf7c' : counts.total ? '#7fd8a6' : '#9a97c0');
    if (result.limit >= 30) announce(computeAlerts(result));
    return counts;
}

/** One sentence about the whole set of services, and whether it is good or bad news. */
export function summarise(counts) {
    if (!counts.total) return { mood: 'unknown', title: 'No services yet', detail: 'Add one to start watching it.' };
    if (counts.DOWN) {
        return { mood: 'down', title: `${counts.DOWN} of ${counts.total} ${counts.DOWN === 1 ? 'services is' : 'services are'} down`,
            detail: 'The ones that need attention are listed below.' };
    }
    if (counts.UNKNOWN === counts.total) {
        return { mood: 'unknown', title: 'Waiting for the first checks', detail: 'Each service is checked as soon as it is added.' };
    }
    return { mood: 'up', title: counts.total === 1 ? 'Your service is working' : 'Everything is working',
        detail: counts.SLOW ? `${counts.SLOW} answering slowly.` : 'Every service answered its last check.' };
}

// Copyright (c) 2026 Sanad Hamad. All rights reserved. See LICENSE.
