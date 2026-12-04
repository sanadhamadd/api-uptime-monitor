/* The API explorer: send any request, and see every call the app's pages have made. */
import { $, el, api, calls, mountShell, loadAll, poll, afterLoad } from '/app.js';

mountShell();

function pretty(text) {
    if (!text) return '';
    try {
        return JSON.stringify(JSON.parse(text), null, 2);
    } catch {
        return text;
    }
}

function item(call) {
    return el('li', {},
        el('details', {},
            el('summary', {},
                el('span', { class: 'method' }, call.method),
                el('span', { class: 'path' }, call.path),
                el('span', { class: 'code s' + String(call.status).charAt(0) }, call.status || 'failed'),
                el('span', { class: 'muted small' }, `${call.ms} ms`)),
            call.request ? el('pre', { class: 'result' }, 'Request body\n' + pretty(call.request)) : null,
            el('pre', { class: 'result' }, 'Response\n' + (pretty(call.response) || '(empty)'))));
}

function drawConsole() {
    const showAutomatic = $('show-auto').checked;
    const list = calls().filter((call) => showAutomatic || !call.automatic).slice(0, 50);
    $('console').replaceChildren(...(list.length
        ? list.map(item)
        : [el('li', { class: 'muted small' }, 'Nothing yet. Send a request, or use a button on another page, and it appears here.')]));
}

const EXAMPLES = [
    ['GET', '/hello?name=Sanad', ''],
    ['GET', '/api/monitors', ''],
    ['GET', '/api/monitors/1', ''],
    ['POST', '/api/monitors/1/check', ''],
    ['GET', '/api/monitors/1/checks?limit=5', ''],
    ['GET', '/api/monitors/1/uptime', ''],
    ['GET', '/api/rooms', ''],
    ['POST', '/api/rooms', '{"name": "My room", "monitorIds": [1, 2]}'],
    ['POST', '/api/monitors', '{"name": "Shop", "url": "https://example.com", "intervalSeconds": 60, "alertContact": "ops@example.com"}'],
    ['GET', '/api/monitors/999', ''],
    ['GET', '/api/monitors/abc', ''],
    ['GET', '/api/monitors/1/checks?limit=0', ''],
    ['POST', '/api/monitors', '{oops'],
    ['PUT', '/hello', ''],
];

const form = $('request-form');
$('examples').replaceChildren(...EXAMPLES.map(([method, path, body]) =>
    el('button', { class: 'chip', type: 'button', onclick: () => {
        form.elements.namedItem('method').value = method;
        form.elements.namedItem('path').value = path;
        form.elements.namedItem('body').value = body;
    } }, `${method} ${path}`)));

form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const method = form.elements.namedItem('method').value;
    const typed = form.elements.namedItem('path').value.trim() || '/';
    const body = form.elements.namedItem('body').value.trim();
    const result = await api(method, typed.startsWith('/') ? typed : '/' + typed, method === 'GET' ? undefined : body);
    $('result').classList.remove('muted');
    $('result').textContent = `HTTP ${result.status || 'failed'}${result.contentType ? '   ' + result.contentType : ''}\n\n`
        + (pretty(result.text) || '(empty body)');
});

$('show-auto').addEventListener('change', drawConsole);
window.addEventListener('uptime-call', (event) => {
    if (!event.detail.automatic || $('show-auto').checked) drawConsole();
});
drawConsole();

// Keeps the sidebar, the tab title and alerts up to date on this page too.
poll(async () => afterLoad(await loadAll(30)), 5000);

// Copyright (c) 2026 Sanad Hamad. All rights reserved. See LICENSE.
