/* One service in detail: its story, its speed over time and every recent check. */
import { $, el, api, icon, mountShell, loadAll, poll, afterLoad, stateOf, pill, plainResult, howChecked, speedOf,
    ticking, dateTime, toast, STATE_LABEL, SLOW_MS } from '/app.js';

mountShell();

const id = Number(window.location.pathname.split('/').pop());
let limit = 20;

function tile(label, value, note, tone) {
    return el('div', { class: 'tile' }, el('span', {}, label), el('strong', { class: tone }, value), note ? el('em', {}, note) : null);
}

/** The response times as a line, with a point per check. */
function chart(checks) {
    const oldestFirst = checks.slice().reverse();
    if (!oldestFirst.length) return el('p', { class: 'muted' }, 'No checks yet.');
    const width = 600;
    const height = 170;
    const times = oldestFirst.map((check) => (check.statusCode === null ? 0 : check.responseTimeMillis));
    const top = Math.max(50, ...times) * 1.15;
    const step = oldestFirst.length > 1 ? (width - 20) / (oldestFirst.length - 1) : 0;
    const x = (index) => 10 + index * step;
    const y = (value) => height - 14 - (value / top) * (height - 30);
    const points = oldestFirst.map((check, index) => `${x(index).toFixed(1)},${y(times[index]).toFixed(1)}`);
    return el('div', {},
        el('svg:svg', { class: 'chart', viewBox: `0 0 ${width} ${height}`, preserveAspectRatio: 'none', role: 'img',
            'aria-label': 'Response time of each recent check' },
            el('svg:line', { x1: 0, y1: y(0), x2: width, y2: y(0), stroke: '#35356a', 'stroke-width': 1 }),
            top > SLOW_MS ? el('svg:line', { x1: 0, y1: y(SLOW_MS), x2: width, y2: y(SLOW_MS), stroke: '#f3cf7c',
                'stroke-width': 1, 'stroke-dasharray': '4 5' }) : null,
            el('svg:polyline', { points: points.join(' '), fill: 'none', stroke: '#b9aaf7', 'stroke-width': 2,
                'stroke-linejoin': 'round', 'vector-effect': 'non-scaling-stroke' }),
            oldestFirst.map((check, index) => el('svg:circle', { cx: x(index), cy: y(times[index]), r: 3.5,
                fill: !check.up ? '#f59089' : check.responseTimeMillis > SLOW_MS ? '#f3cf7c' : '#7fd8a6' },
                el('svg:title', {}, `${dateTime(check.checkedAt)}: ${plainResult(check)}, ${check.responseTimeMillis} ms`)))),
        el('div', { class: 'chart-caption' }, el('span', {}, 'older'), el('span', {}, `tallest point: ${Math.max(...times)} ms`),
            el('span', {}, 'newest')));
}

async function checkNow(monitor) {
    const result = await api('POST', `/api/monitors/${id}/check`);
    if (result.ok) toast(`${monitor.name}: ${plainResult(result.data)}`, !result.data.up);
    else toast(`Could not check it (error ${result.status}).`, true);
    refresh();
}

async function remove(monitor) {
    if (!window.confirm(`Stop watching “${monitor.name}”? Its history is deleted too.`)) return;
    const result = await api('DELETE', `/api/monitors/${id}`);
    if (result.ok) window.location.href = '/services';
    else toast(`Could not delete it (error ${result.status}).`, true);
}

async function update() {
    afterLoad(await loadAll(30));       // keeps the sidebar, the tab title and alerts up to date
    const [found, history, figures] = await Promise.all([
        api('GET', `/api/monitors/${id}`, undefined, { automatic: true }),
        api('GET', `/api/monitors/${id}/checks?limit=${encodeURIComponent(limit)}`, undefined, { automatic: true }),
        api('GET', `/api/monitors/${id}/uptime`, undefined, { automatic: true }),
    ]);
    if (!found.ok) {
        $('story').className = 'headline down';
        $('story-title').textContent = found.status === 404 ? 'This service does not exist' : 'Cannot load this service';
        $('story-detail').textContent = found.status === 404 ? 'It may have been deleted.' : `The server answered ${found.status}.`;
        return;
    }
    const monitor = found.data;
    const uptime = figures.ok ? figures.data : null;
    const checks = history.ok ? history.data : [];
    const last = (uptime && uptime.lastCheck) || checks[0] || null;
    const state = stateOf(monitor, last);

    document.querySelector('.back').replaceChildren(icon('back'), 'Back to all services');
    $('service-name').replaceChildren(monitor.name, ' ', pill(state));
    $('service-actions').replaceChildren(
        el('button', { class: 'btn primary', type: 'button', onclick: () => checkNow(monitor) }, 'Check now'),
        el('a', { class: 'btn', href: `/services?edit=${id}` }, 'Change'),
        el('button', { class: 'btn quiet danger', type: 'button', onclick: () => remove(monitor) }, 'Delete'));

    // The story: one or two sentences that say how it is doing.
    $('story').className = 'headline ' + ({ UP: 'up', SLOW: 'up', DOWN: 'down', UNKNOWN: '' }[state]);
    $('story-title').textContent = `${monitor.name} is ${STATE_LABEL[state].toLowerCase()}`;
    $('story-detail').replaceChildren(el('span', {}, last
        ? [plainResult(last), '. ', monitor.statusChangedAt
            ? [state === 'DOWN' ? 'Down for ' : 'Working for ', ticking('for', monitor.statusChangedAt), '.'] : null]
        : 'Its first check runs within a second of being added.'));

    const percent = uptime && uptime.uptimePercent !== null ? uptime.uptimePercent : null;
    const average = uptime ? uptime.averageResponseTimeMillis : null;
    $('tiles').replaceChildren(
        tile('Online', percent === null ? '–' : `${percent}%`, 'of the time',
            percent === null ? '' : percent >= 99 ? 'tone-good' : percent >= 90 ? 'tone-slow' : 'tone-bad'),
        tile('Usual speed', average === null ? '–' : speedOf(average).word, average === null ? '' : `${average} ms on average`,
            average === null ? '' : speedOf(average).tone),
        tile('Checks passed', uptime ? `${uptime.upChecks} of ${uptime.totalChecks}` : '–', 'kept in history'),
        tile('Last checked', last ? ticking('ago', last.checkedAt) : 'not yet', ''));

    $('chart').replaceChildren(chart(checks));
    $('how').replaceChildren(
        el('li', {}, icon('orbit'), el('span', {}, howChecked(monitor))),
        el('li', {}, icon('clock'), el('span', {}, 'If it does not answer within 10 seconds, the check counts as failed.')),
        el('li', {}, icon('user'), el('span', {}, monitor.alertContact
            ? `When it goes down or comes back, the alert names ${monitor.alertContact}.`
            : 'Nobody is named to hear about problems. Use “Change” to add someone.')));
    $('tech').replaceChildren(
        el('dt', {}, 'Address'), el('dd', {}, monitor.url),
        el('dt', {}, 'Status code'), el('dd', {}, last ? (last.statusCode === null ? 'no answer' : last.statusCode) : '–'),
        el('dt', {}, 'Server message'), el('dd', {}, last ? last.message : '–'),
        el('dt', {}, 'Must contain'), el('dd', {}, monitor.expectedKeyword || '(nothing: status code only)'),
        el('dt', {}, 'Interval'), el('dd', {}, `${monitor.intervalSeconds} s`),
        el('dt', {}, 'Status since'), el('dd', {}, dateTime(monitor.statusChangedAt)),
        el('dt', {}, 'API'), el('dd', {}, `GET /api/monitors/${id}`));

    const error = $('limit-error');
    if (!history.ok) {
        const problem = history.data || {};
        error.textContent = `The server refused this (error ${history.status}): `
            + (problem.errors && problem.errors.limit ? `the number ${problem.errors.limit}` : problem.detail || history.text);
        error.hidden = false;
    } else {
        error.hidden = true;
    }
    $('checks').replaceChildren(...(checks.length
        ? checks.map((check) => el('tr', {},
            el('td', {}, dateTime(check.checkedAt)),
            el('td', { class: check.up ? 'tone-good' : 'tone-bad' }, plainResult(check)),
            el('td', { class: 'num' }, `${check.responseTimeMillis} ms`),
            el('td', { class: 'num' }, check.statusCode === null ? 'no answer' : check.statusCode)))
        : [el('tr', {}, el('td', { colspan: 4, class: 'muted' }, history.ok ? 'No checks yet.' : 'Nothing to show.'))]));
}

$('limit-load').addEventListener('click', () => {
    limit = $('limit').value;
    refresh();
});

const refresh = poll(update, 4000);

// Copyright (c) 2026 Sanad Hamad. All rights reserved. See LICENSE.
