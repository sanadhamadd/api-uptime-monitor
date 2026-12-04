/* The History page: every stored check of every service, with two filters. */
import { $, el, mountShell, loadAll, poll, afterLoad, plainResult, dateTime, HISTORY } from '/app.js';

mountShell();

const serviceFilter = $('filter-service');
const resultFilter = $('filter-result');
let latest = null;

function draw() {
    if (!latest) return;
    const wantedService = serviceFilter.value;
    const wantedResult = resultFilter.value;
    const all = latest.monitors
        .filter((monitor) => !wantedService || String(monitor.id) === wantedService)
        .flatMap((monitor) => ((latest.data.get(monitor.id) || {}).checks || []).map((check) => ({ monitor, check })))
        .filter(({ check }) => !wantedResult || (wantedResult === 'up') === check.up)
        .sort((a, b) => Date.parse(b.check.checkedAt) - Date.parse(a.check.checkedAt));
    const shown = all.slice(0, 300);
    $('count').textContent = all.length > shown.length
        ? `Showing the newest ${shown.length} of ${all.length} checks` : `${all.length} ${all.length === 1 ? 'check' : 'checks'}`;
    $('rows').replaceChildren(...(shown.length
        ? shown.map(({ monitor, check }) => el('tr', {},
            el('td', {}, dateTime(check.checkedAt)),
            el('td', {}, el('a', { href: `/services/${monitor.id}` }, monitor.name)),
            el('td', { class: check.up ? 'tone-good' : 'tone-bad' }, plainResult(check)),
            el('td', { class: 'num' }, `${check.responseTimeMillis} ms`),
            el('td', { class: 'num' }, check.statusCode === null ? 'no answer' : check.statusCode)))
        : [el('tr', {}, el('td', { colspan: 5, class: 'muted' }, 'No checks match.'))]));
}

async function update() {
    const result = await loadAll(HISTORY);
    afterLoad(result);
    if (!result.ok) return;
    latest = result;
    // Keep the list of services in the filter up to date without losing the choice.
    const chosen = serviceFilter.value;
    serviceFilter.replaceChildren(el('option', { value: '' }, 'All services'),
        ...result.monitors.map((monitor) => el('option', { value: monitor.id }, monitor.name)));
    serviceFilter.value = result.monitors.some((m) => String(m.id) === chosen) ? chosen : '';
    draw();
}

serviceFilter.addEventListener('change', draw);
resultFilter.addEventListener('change', draw);
poll(update, 5000);

// Copyright (c) 2026 Sanad Hamad. All rights reserved. See LICENSE.
