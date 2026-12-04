/* The Overview page: one sentence about everything, the 3D view, and what needs attention. */
import { $, el, api, mountShell, loadAll, poll, afterLoad, summarise, serviceCard, stateOf, plainResult, httpExchange, clockTime,
    toast }
    from '/app.js';

mountShell();

let orbit = null;
let selectedId = null;
let latest = null;
let firstLoad = true;
const seenChecks = new Set();

// The short "how it works" strip, shown until it is dismissed once.
if (localStorage.getItem('uptime-howto') !== 'done') $('howto').hidden = false;
$('howto-close').addEventListener('click', () => {
    localStorage.setItem('uptime-howto', 'done');
    $('howto').hidden = true;
});

/** Loads the 3D view. If the browser cannot draw 3D, the rest of the page still works. */
async function startOrbit() {
    try {
        const { createOrbit } = await import('/orbit.js');
        orbit = createOrbit($('orbit'), { onSelect: select });
    } catch (error) {
        $('orbit').append(el('div', { class: 'orbit-fallback' },
            'The 3D view is not available in this browser. Everything it shows is also in the cards and lists on this page.'));
    }
}

function select(id) {
    selectedId = id;
    if (orbit) orbit.select(id);
    renderSelected();
}

async function checkNow(monitor) {
    const result = await api('POST', `/api/monitors/${monitor.id}/check`);
    if (result.ok) toast(`${monitor.name}: ${plainResult(result.data)}`, !result.data.up);
    else toast(`Could not check ${monitor.name} (error ${result.status}).`, true);
    refresh();
}

function renderSelected() {
    const box = $('selected');
    const monitor = latest && latest.monitors.find((m) => m.id === selectedId);
    if (!monitor) {
        box.replaceChildren(el('div', { class: 'empty' }, el('strong', {}, 'No service selected'),
            'Click a planet to see how that service is doing.'));
        return;
    }
    box.replaceChildren(serviceCard(monitor, latest.data.get(monitor.id), [
        el('button', { class: 'btn small', type: 'button', onclick: () => checkNow(monitor) }, 'Check now'),
        el('a', { class: 'btn small quiet', href: `/services/${monitor.id}` }, 'Open its page'),
    ]));
}

const lowerFirst = (text) => text.charAt(0).toLowerCase() + text.slice(1);
const detailOf = (check) => (check
    ? plainResult(check) + (check.statusCode !== null ? ` · ${check.responseTimeMillis} ms` : '') : 'Waiting for its first check');

function tile(label, value, note, tone) {
    return el('div', { class: 'tile' }, el('span', {}, label), el('strong', { class: tone }, value), note ? el('em', {}, note) : null);
}

async function update() {
    const result = await loadAll(30);
    const counts = afterLoad(result);
    if (!result.ok) {
        $('headline').className = 'headline down';
        $('headline-title').textContent = result.status === 401 ? 'An API key is needed' : 'Cannot reach the application';
        $('headline-detail').textContent = result.status === 401
            ? 'Open "API key" at the bottom of the sidebar.' : 'Trying again in a moment.';
        return;
    }
    latest = result;
    const entry = (monitor) => result.data.get(monitor.id) || { checks: [] };
    const state = (monitor) => stateOf(monitor, entry(monitor).checks[0]);

    const summary = summarise(counts);
    $('headline').className = 'headline ' + summary.mood;
    $('headline-title').textContent = summary.title;
    $('headline-detail').textContent = summary.detail;
    $('tiles').replaceChildren(
        tile('Working', counts.UP + counts.SLOW, `of ${counts.total}`, 'tone-good'),
        tile('Down', counts.DOWN, counts.DOWN ? 'need attention' : 'none', counts.DOWN ? 'tone-bad' : ''),
        tile('Slow', counts.SLOW, 'over 1 second', counts.SLOW ? 'tone-slow' : ''),
        tile('Not checked yet', counts.UNKNOWN, ''));

    // The 3D view, and a spark for every check that is new since the last look.
    if (orbit) {
        orbit.setServices(result.monitors.map((monitor) => ({ id: monitor.id, name: monitor.name,
            intervalSeconds: monitor.intervalSeconds, state: state(monitor), detail: detailOf(entry(monitor).checks[0]) })));
        orbit.setCaption(summary.title);
    }
    const fresh = [];
    for (const monitor of result.monitors) {
        entry(monitor).checks.slice().reverse().forEach((check) => {
            const key = `${monitor.id}|${check.checkedAt}`;
            if (seenChecks.has(key)) return;
            seenChecks.add(key);
            fresh.push(key);
            if (!firstLoad && orbit) orbit.pulse(monitor.id, httpExchange(monitor, check));
        });
    }

    if (!result.monitors.some((m) => m.id === selectedId)) {
        const pick = result.monitors.find((m) => m.status === 'DOWN') || result.monitors[0];
        selectedId = pick ? pick.id : null;
        if (orbit) orbit.select(selectedId);
    }
    renderSelected();

    const troubled = result.monitors.filter((m) => ['DOWN', 'SLOW'].includes(state(m)));
    $('attention').replaceChildren(...(troubled.length
        ? troubled.map((monitor) => {
            const last = entry(monitor).checks[0];
            return el('a', { href: `/services/${monitor.id}`, class: state(monitor) },
                el('strong', {}, monitor.name),
                el('span', {}, last ? plainResult(last) : 'Not checked yet',
                    state(monitor) === 'SLOW' ? ` · it took ${last.responseTimeMillis} ms` : '',
                    monitor.alertContact ? ` · told: ${monitor.alertContact}` : ''));
        })
        : [el('p', { class: 'muted' }, result.monitors.length ? 'Nothing. Every service answered its last check.' : 'No services yet.')]));

    const recent = result.monitors
        .flatMap((monitor) => entry(monitor).checks.map((check) => ({ monitor, check })))
        .sort((a, b) => Date.parse(b.check.checkedAt) - Date.parse(a.check.checkedAt))
        .slice(0, 9);
    $('activity').replaceChildren(...(recent.length
        ? recent.map(({ monitor, check }) => el('li', {
            class: !firstLoad && fresh.includes(`${monitor.id}|${check.checkedAt}`) ? 'new' : null },
            el('time', {}, clockTime(check.checkedAt)),
            el('i', { class: 'dot ' + (!check.up ? 'down' : check.responseTimeMillis > 1000 ? 'slow' : 'up') }),
            el('span', { class: 'what' }, el('b', {}, monitor.name), ': ', lowerFirst(plainResult(check)),
                check.statusCode !== null ? ` · ${check.responseTimeMillis} ms` : '')))
        : [el('li', { class: 'muted' }, 'No checks yet.')]));
    firstLoad = false;
}

let refresh = () => {};
startOrbit().then(() => { refresh = poll(update, 3000); });

// Copyright (c) 2026 Sanad Hamad. All rights reserved. See LICENSE.
