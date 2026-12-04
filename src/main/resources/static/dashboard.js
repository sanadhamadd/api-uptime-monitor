'use strict';

/*
 * The Uptime Control Room.
 *
 * This page keeps no data of its own. Everything it shows comes from the REST
 * API through fetch(), the browser's way of making an HTTP call, and every
 * button sends one more call. The HTTP console at the bottom lists them all.
 */

const REFRESH_MS = 5000;
const STRIP_SIZE = 30;
const ALERT_HISTORY = 100;
const SLOW_MS = 1000;        // answers slower than this are shown in amber

/** Colour class for a value: green when good, amber in between, red when poor. */
function grade(value, good, poor, higherIsBetter) {
    if (value === null || value === undefined) return null;
    if (higherIsBetter) return value >= good ? 'good' : value < poor ? 'poor' : 'slow';
    return value <= good ? 'good' : value > poor ? 'poor' : 'slow';
}

const state = {
    monitors: [],
    data: new Map(),       // monitor id -> { checks, uptime }
    editingId: null,
    detailsId: null,
    refreshing: false,
    seenAlerts: null,      // alert keys already shown, so only new ones notify
    keyWarningShown: false,
};
const calls = [];

// ---------- Small helpers ----------

const $ = (id) => document.getElementById(id);

/** Builds an element. Text is always added as text, never as HTML, so data cannot inject markup. */
function el(tag, props = {}, ...children) {
    const node = document.createElement(tag);
    for (const [name, value] of Object.entries(props)) {
        if (value === null || value === undefined || value === false) continue;
        if (name === 'class') node.className = value;
        else if (name.startsWith('on')) node.addEventListener(name.slice(2), value);
        else node.setAttribute(name, value === true ? '' : value);
    }
    for (const child of children.flat()) {
        if (child !== null && child !== undefined && child !== false) {
            node.append(child instanceof Node ? child : String(child));
        }
    }
    return node;
}

function ago(iso) {
    if (!iso) return 'never';
    const seconds = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 1000));
    if (seconds < 60) return seconds + ' s ago';
    const minutes = Math.round(seconds / 60);
    if (minutes < 60) return minutes + ' min ago';
    const hours = Math.round(minutes / 60);
    return hours < 24 ? hours + ' h ago' : Math.round(hours / 24) + ' d ago';
}

const when = (iso) => (iso ? new Date(iso).toLocaleString() : '–');

function pretty(text) {
    if (!text) return '';
    try {
        return JSON.stringify(JSON.parse(text), null, 2);
    } catch {
        return text.length > 4000 ? text.slice(0, 4000) + '…' : text;
    }
}

let toastTimer;
function toast(message, bad = false) {
    const box = $('toast');
    box.textContent = message;
    box.className = 'toast' + (bad ? ' bad' : '');
    box.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { box.hidden = true; }, 5000);
}

// ---------- Calling the API ----------

/**
 * Sends one HTTP call to this application and records it in the HTTP console.
 * Returns { ok, status, data, text, contentType }; it never throws.
 */
async function api(method, path, body, automatic = false) {
    const headers = {};
    const key = $('api-key').value.trim();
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

    record({ method, path, status, ms: Math.round(performance.now() - started), request: payload, response: text, automatic });
    if (status === 401 && !state.keyWarningShown) {
        state.keyWarningShown = true;
        toast('This server needs an API key. Enter it at the top right.', true);
    }
    return { ok: status >= 200 && status < 300, status, data, text, contentType };
}

function record(call) {
    calls.unshift(call);
    calls.length = Math.min(calls.length, 100);
    if (!call.automatic || $('show-auto').checked) {
        const list = $('console');
        if (list.firstElementChild && list.firstElementChild.classList.contains('placeholder')) list.replaceChildren();
        list.prepend(consoleItem(call));
        while (list.children.length > 40) list.lastElementChild.remove();
    }
}

function consoleItem(call) {
    return el('li', {},
        el('details', {},
            el('summary', {},
                el('span', { class: 'method' }, call.method),
                el('span', { class: 'path' }, call.path),
                el('span', { class: 'code s' + String(call.status).charAt(0) }, call.status || 'failed'),
                el('span', { class: 'muted small' }, call.ms + ' ms')),
            call.request ? el('pre', { class: 'result' }, 'Request body\n' + pretty(call.request)) : null,
            el('pre', { class: 'result' }, 'Response\n' + (pretty(call.response) || '(empty)'))));
}

function renderConsole() {
    const list = $('console');
    const show = $('show-auto').checked;
    const items = calls.filter((call) => show || !call.automatic).slice(0, 40);
    list.replaceChildren(...(items.length
        ? items.map(consoleItem)
        : [el('li', { class: 'muted small placeholder' }, 'No calls yet. Use a button above and it appears here.')]));
}

// ---------- Refreshing everything ----------

async function refresh() {
    if (state.refreshing) return;
    state.refreshing = true;
    try {
        const list = await api('GET', '/api/monitors', undefined, true);
        if (!list.ok) {
            setLive(false, list.status === 401 ? 'API key needed' : 'Cannot reach the API');
            return;
        }
        state.monitors = list.data;
        const entries = await Promise.all(state.monitors.map(async (monitor) => {
            const [checks, uptime] = await Promise.all([
                api('GET', `/api/monitors/${monitor.id}/checks?limit=${ALERT_HISTORY}`, undefined, true),
                api('GET', `/api/monitors/${monitor.id}/uptime`, undefined, true),
            ]);
            return [monitor.id, { checks: checks.ok ? checks.data : [], uptime: uptime.ok ? uptime.data : null }];
        }));
        state.data = new Map(entries);
        setLive(true, 'Live · updated ' + new Date().toLocaleTimeString());
        renderBanner();
        renderServices();
        renderAlerts();
        if (state.detailsId !== null) renderDetailsStats();
    } finally {
        state.refreshing = false;
    }
}

function setLive(ok, text) {
    $('live').classList.toggle('offline', !ok);
    $('live-text').textContent = text;
}

function renderBanner() {
    const monitors = state.monitors;
    const down = monitors.filter((m) => m.status === 'DOWN');
    const unchecked = monitors.filter((m) => m.status === 'UNKNOWN');
    let mood;
    let title;
    let detail;
    if (!monitors.length) {
        [mood, title, detail] = ['unknown', 'No services yet', 'Add one on the right to start monitoring it.'];
    } else if (down.length) {
        [mood, title, detail] = ['down', `${down.length} of ${monitors.length} services down`,
            'Down: ' + down.map((m) => m.name).join(', ')];
    } else if (unchecked.length === monitors.length) {
        [mood, title, detail] = ['unknown', 'Waiting for the first checks', 'Each service is checked as soon as it is added.'];
    } else {
        const checked = monitors.length - unchecked.length;
        [mood, title, detail] = ['up', checked === 1 ? 'The checked service is up' : `All ${checked} checked services are up`,
            unchecked.length ? `${unchecked.length} not checked yet` : 'Everything answers as expected.'];
    }
    $('banner').className = 'banner ' + mood;
    $('banner-title').textContent = title;
    $('banner-detail').textContent = detail;
}

// ---------- Service cards ----------

function renderServices() {
    const box = $('services');
    const count = state.monitors.length;
    $('service-count').textContent = count + (count === 1 ? ' service' : ' services');
    box.replaceChildren(...(count
        ? state.monitors.map(card)
        : [el('div', { class: 'empty' }, 'No services are monitored yet. Add one, or pick an example on the right.')]));
}

function metric(label, value, tone) {
    return el('div', { class: 'metric' }, el('span', {}, label), el('strong', { class: tone }, value));
}

function card(monitor) {
    const data = state.data.get(monitor.id) || { checks: [], uptime: null };
    const uptime = data.uptime;
    const last = uptime && uptime.lastCheck;

    const strip = el('div', { class: 'strip', title: 'Last 30 checks, oldest on the left' });
    const recent = data.checks.slice(0, STRIP_SIZE).reverse();
    for (let i = recent.length; i < STRIP_SIZE; i++) strip.append(el('i'));
    for (const check of recent) {
        const kind = !check.up ? 'down' : check.responseTimeMillis > SLOW_MS ? 'slow' : 'up';
        strip.append(el('i', { class: kind, title: `${when(check.checkedAt)}: ${check.message} (${check.responseTimeMillis} ms)` }));
    }

    return el('article', { class: 'card ' + monitor.status },
        el('div', { class: 'card-head' },
            el('span', { class: 'card-name' }, monitor.name),
            el('span', { class: 'badge ' + monitor.status }, monitor.status)),
        el('div', { class: 'card-url mono' }, monitor.url),
        el('div', { class: 'metrics' },
            metric('Uptime', uptime && uptime.uptimePercent !== null ? uptime.uptimePercent + '%' : '–',
                grade(uptime && uptime.uptimePercent, 99, 90, true)),
            metric('Response', last && last.statusCode !== null ? last.responseTimeMillis + ' ms' : '–',
                last && last.statusCode !== null ? grade(last.responseTimeMillis, 300, SLOW_MS, false) : null),
            metric('Checked', last ? ago(last.checkedAt) : 'not yet'),
            metric('Every', monitor.intervalSeconds + ' s')),
        strip,
        el('div', { class: 'contact' },
            monitor.alertContact
                ? el('span', { class: 'tag contact-tag', title: 'Who is alerted' }, 'Alerts: ' + monitor.alertContact)
                : 'No contact named: changes go to the log'),
        monitor.expectedKeyword
            ? el('div', {}, el('span', { class: 'tag keyword-tag', title: 'Text the page must contain' }, `Must contain "${monitor.expectedKeyword}"`))
            : null,
        last && !last.up ? el('div', { class: 'contact' }, 'Last result: ', el('strong', {}, last.message)) : null,
        el('div', { class: 'card-actions' },
            el('button', { class: 'button small-button', type: 'button', onclick: () => checkNow(monitor) }, 'Check now'),
            el('button', { class: 'button ghost small-button', type: 'button', onclick: () => openDetails(monitor.id) }, 'Details'),
            el('button', { class: 'button ghost small-button', type: 'button', onclick: () => startEdit(monitor) }, 'Edit'),
            el('button', { class: 'button ghost small-button danger', type: 'button', onclick: () => removeMonitor(monitor) }, 'Delete')));
}

async function checkNow(monitor) {
    const result = await api('POST', `/api/monitors/${monitor.id}/check`);
    if (result.ok) {
        const r = result.data;
        toast(`${monitor.name}: ${r.up ? 'up' : 'down'}. ${r.message}`, !r.up);
    } else {
        toast(`Could not check ${monitor.name} (${result.status}): ${(result.data && result.data.detail) || result.text}`, true);
    }
    refresh();
}

async function removeMonitor(monitor) {
    if (!confirm(`Stop monitoring "${monitor.name}"? Its history is deleted too.`)) return;
    const result = await api('DELETE', `/api/monitors/${monitor.id}`);
    if (result.ok) {
        toast(`Stopped monitoring ${monitor.name}.`);
        if (state.editingId === monitor.id) resetForm();
        if (state.detailsId === monitor.id) closeDetails();
    } else {
        toast(`Could not delete ${monitor.name} (${result.status}).`, true);
    }
    refresh();
}

// ---------- Add and edit form ----------

const form = () => $('monitor-form');
const field = (name) => form().elements.namedItem(name);

function clearFormErrors() {
    document.querySelectorAll('.field-error').forEach((span) => { span.textContent = ''; });
    $('form-error').hidden = true;
}

function resetForm() {
    state.editingId = null;
    form().reset();
    clearFormErrors();
    $('form-title').textContent = 'Add a service';
    $('form-submit').textContent = 'Add service';
    $('form-cancel').hidden = true;
}

function fillForm(values) {
    for (const name of ['name', 'url', 'intervalSeconds', 'expectedKeyword', 'alertContact']) {
        field(name).value = values[name] === null || values[name] === undefined ? '' : values[name];
    }
}

function startEdit(monitor) {
    state.editingId = monitor.id;
    clearFormErrors();
    fillForm(monitor);
    $('form-title').textContent = `Edit service ${monitor.id}`;
    $('form-submit').textContent = 'Save changes';
    $('form-cancel').hidden = false;
    form().scrollIntoView({ behavior: 'smooth', block: 'center' });
    field('name').focus();
}

async function submitForm(event) {
    event.preventDefault();
    clearFormErrors();
    const body = {
        name: field('name').value,
        url: field('url').value.trim(),
        intervalSeconds: Number(field('intervalSeconds').value),
        expectedKeyword: field('expectedKeyword').value || null,
        alertContact: field('alertContact').value || null,
    };
    const editing = state.editingId;
    const result = editing === null
        ? await api('POST', '/api/monitors', body)
        : await api('PUT', `/api/monitors/${editing}`, body);

    if (result.ok) {
        toast(editing === null
            ? `Added "${result.data.name}" as monitor ${result.data.id}. Its first check runs within a second.`
            : `Saved "${result.data.name}".`);
        resetForm();
        refresh();
        return;
    }
    const problem = result.data || {};
    if (problem.errors) {
        document.querySelectorAll('.field-error').forEach((span) => {
            if (problem.errors[span.dataset.for]) span.textContent = problem.errors[span.dataset.for];
        });
    }
    $('form-error').textContent = `The server answered ${result.status}: ${problem.detail || result.text || 'no response'}`;
    $('form-error').hidden = false;
}

function formExamples() {
    const here = window.location.origin;
    return [
        ['This app (up)', { name: 'This application', url: `${here}/hello?name=Control%20Room`, intervalSeconds: 30,
            expectedKeyword: 'Hello', alertContact: 'you@example.com' }],
        ['A missing page (down, 404)', { name: 'Missing page', url: `${here}/no-such-page`, intervalSeconds: 30,
            expectedKeyword: '', alertContact: 'On-call team, oncall@example.com' }],
        ['Wrong content (down)', { name: 'Wrong content', url: `${here}/hello`, intervalSeconds: 30,
            expectedKeyword: 'Goodbye', alertContact: 'Web team' }],
        ['A real website', { name: 'Example.com', url: 'https://example.com', intervalSeconds: 60,
            expectedKeyword: 'Example Domain', alertContact: '' }],
        ['Address with a password (refused)', { name: 'Not allowed', url: 'https://admin:secret@example.com/',
            intervalSeconds: 60, expectedKeyword: '', alertContact: '' }],
        ['Invalid form (400)', { name: '', url: 'example.com', intervalSeconds: 1, expectedKeyword: '', alertContact: '' }],
    ];
}

// ---------- Details and history ----------

async function openDetails(id) {
    state.detailsId = id;
    $('details').hidden = false;
    renderDetailsStats();
    await loadHistory();
    $('details').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function closeDetails() {
    state.detailsId = null;
    $('details').hidden = true;
}

function stat(label, value) {
    return el('div', { class: 'stat' }, el('span', {}, label), el('strong', {}, value));
}

function renderDetailsStats() {
    const monitor = state.monitors.find((m) => m.id === state.detailsId);
    if (!monitor) {
        closeDetails();
        return;
    }
    const uptime = (state.data.get(monitor.id) || {}).uptime;
    $('details-title').textContent = `${monitor.name} · monitor ${monitor.id}`;
    $('details-stats').replaceChildren(
        stat('Status', monitor.status),
        stat('Since', monitor.statusChangedAt ? ago(monitor.statusChangedAt) : 'not checked yet'),
        stat('Uptime', uptime && uptime.uptimePercent !== null ? uptime.uptimePercent + '%' : '–'),
        stat('Checks up / total', uptime ? `${uptime.upChecks} / ${uptime.totalChecks}` : '–'),
        stat('Average response', uptime && uptime.averageResponseTimeMillis !== null ? uptime.averageResponseTimeMillis + ' ms' : '–'),
        stat('Alerts go to', monitor.alertContact || 'the log'));
}

async function loadHistory() {
    const limit = $('history-limit').value;
    const result = await api('GET', `/api/monitors/${state.detailsId}/checks?limit=${encodeURIComponent(limit)}`);
    const rows = $('history-rows');
    const error = $('history-error');
    if (!result.ok) {
        const problem = result.data || {};
        const reason = problem.errors && problem.errors.limit ? `limit ${problem.errors.limit}` : problem.detail;
        error.textContent = `The server answered ${result.status}: ${reason || result.text}`;
        error.hidden = false;
        rows.replaceChildren();
        return;
    }
    error.hidden = true;
    rows.replaceChildren(...(result.data.length
        ? result.data.map((check) => el('tr', {},
            el('td', {}, when(check.checkedAt)),
            el('td', { class: check.up ? 'ok' : 'bad' }, check.up ? 'Up' : 'Down'),
            el('td', {}, check.statusCode === null ? 'no answer' : check.statusCode),
            el('td', {}, check.responseTimeMillis + ' ms'),
            el('td', {}, check.message)))
        : [el('tr', {}, el('td', { colspan: '5', class: 'muted' }, 'No checks yet.'))]));
}

// ---------- Alert log and desktop alerts ----------

/** Finds every change between up and down in each service's recent checks, newest first. */
function computeAlerts() {
    const alerts = [];
    for (const monitor of state.monitors) {
        const oldestFirst = ((state.data.get(monitor.id) || {}).checks || []).slice().reverse();
        let previous = null;
        for (const check of oldestFirst) {
            const changed = previous === null ? !check.up : previous !== check.up;
            if (changed) {
                alerts.push({ key: `${monitor.id}|${check.checkedAt}`, monitor, down: !check.up,
                    at: check.checkedAt, message: check.message });
            }
            previous = check.up;
        }
    }
    return alerts.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
}

function renderAlerts() {
    const alerts = computeAlerts();
    $('alerts').replaceChildren(...(alerts.length
        ? alerts.slice(0, 30).map((alert) => el('li', { class: alert.down ? 'down' : 'up' },
            el('strong', {}, `${alert.monitor.name} ${alert.down ? 'went down' : 'is back up'}`),
            el('span', { class: 'muted' }, `${when(alert.at)} · ${alert.message}`),
            el('div', {}, 'Alerted: ', alert.monitor.alertContact || 'nobody named, written to the log')))
        : [el('li', { class: 'muted' }, 'No alerts. Every service has stayed the same.')]));

    const keys = new Set(alerts.map((alert) => alert.key));
    if (state.seenAlerts !== null) {
        for (const alert of alerts) {
            if (!state.seenAlerts.has(alert.key)) announce(alert);
        }
    }
    state.seenAlerts = keys;
}

function announce(alert) {
    const text = `${alert.monitor.name} ${alert.down ? 'is DOWN' : 'is back up'}: ${alert.message}`;
    toast(text, alert.down);
    if ('Notification' in window && Notification.permission === 'granted') {
        new Notification(alert.down ? 'Service down' : 'Service back up', {
            body: alert.monitor.alertContact ? `${text}\nAlert for ${alert.monitor.alertContact}` : text,
        });
    }
}

function updateNotifyButton() {
    const button = $('notify-button');
    if (!('Notification' in window)) {
        button.textContent = 'Desktop alerts not supported';
        button.disabled = true;
    } else if (Notification.permission === 'granted') {
        button.textContent = 'Desktop alerts on';
        button.disabled = true;
    } else if (Notification.permission === 'denied') {
        button.textContent = 'Desktop alerts blocked by the browser';
        button.disabled = true;
    }
}

// ---------- Request builder ----------

function requestExamples() {
    return [
        ['GET', '/hello?name=Sanad', ''],
        ['GET', '/api/monitors', ''],
        ['GET', '/api/monitors/1', ''],
        ['POST', '/api/monitors/1/check', ''],
        ['GET', '/api/monitors/1/checks?limit=5', ''],
        ['GET', '/api/monitors/1/uptime', ''],
        ['POST', '/api/monitors', '{"name": "Shop", "url": "https://example.com", "intervalSeconds": 60, "alertContact": "ops@example.com"}'],
        ['GET', '/api/monitors/999', ''],
        ['GET', '/api/monitors/abc', ''],
        ['GET', '/api/monitors/1/checks?limit=0', ''],
        ['POST', '/api/monitors', '{oops'],
        ['PUT', '/hello', ''],
    ];
}

async function sendRequest(event) {
    event.preventDefault();
    const requestForm = $('request-form');
    const method = requestForm.elements.namedItem('method').value;
    const path = requestForm.elements.namedItem('path').value.trim() || '/';
    const body = requestForm.elements.namedItem('body').value.trim();
    const result = await api(method, path.startsWith('/') ? path : '/' + path, method === 'GET' ? undefined : body);
    $('request-result').classList.remove('muted');
    $('request-result').textContent =
        `HTTP ${result.status || 'failed'}${result.contentType ? '   ' + result.contentType : ''}\n\n${pretty(result.text) || '(empty body)'}`;
    if (method !== 'GET') refresh();
}

// ---------- Start ----------

function start() {
    const keyInput = $('api-key');
    keyInput.value = sessionStorage.getItem('uptime-api-key') || '';
    keyInput.addEventListener('change', () => {
        sessionStorage.setItem('uptime-api-key', keyInput.value.trim());
        state.keyWarningShown = false;
        refresh();
    });

    form().addEventListener('submit', submitForm);
    $('form-cancel').addEventListener('click', resetForm);
    $('examples').replaceChildren(...formExamples().map(([label, values]) =>
        el('button', { class: 'chip', type: 'button', onclick: () => { resetForm(); fillForm(values); } }, label)));

    $('details-close').addEventListener('click', closeDetails);
    $('history-load').addEventListener('click', loadHistory);

    $('request-form').addEventListener('submit', sendRequest);
    $('request-examples').replaceChildren(...requestExamples().map(([method, path, body]) =>
        el('button', {
            class: 'chip', type: 'button', onclick: () => {
                const requestForm = $('request-form');
                requestForm.elements.namedItem('method').value = method;
                requestForm.elements.namedItem('path').value = path;
                requestForm.elements.namedItem('body').value = body;
            },
        }, `${method} ${path}`)));

    $('show-auto').addEventListener('change', renderConsole);
    $('notify-button').addEventListener('click', async () => {
        await Notification.requestPermission();
        updateNotifyButton();
    });
    updateNotifyButton();
    renderConsole();

    refresh();
    setInterval(() => { if (!document.hidden) refresh(); }, REFRESH_MS);
}

start();

// Copyright (c) 2026 Sanad Hamad. All rights reserved. See LICENSE.
