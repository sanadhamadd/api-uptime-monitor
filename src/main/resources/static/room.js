/* One room: its services in 3D, and a card for each of them. */
import { $, el, api, icon, mountShell, loadAll, poll, afterLoad, serviceCard, stateOf, plainResult, httpExchange, toast }
    from '/app.js';

mountShell();

const id = Number(window.location.pathname.split('/').pop());
let orbit = null;
let selectedId = null;
let latest = null;
let members = [];
let firstLoad = true;
const seenChecks = new Set();

async function startOrbit() {
    try {
        const { createOrbit } = await import('/orbit.js');
        orbit = createOrbit($('orbit'), { onSelect: select });
    } catch (error) {
        $('orbit').append(el('div', { class: 'orbit-fallback' },
            'The 3D view is not available in this browser. The cards below show the same services.'));
    }
}

function select(serviceId) {
    selectedId = serviceId;
    if (orbit) orbit.select(serviceId);
    renderSelected();
}

async function checkNow(monitor) {
    const result = await api('POST', `/api/monitors/${monitor.id}/check`);
    if (result.ok) toast(`${monitor.name}: ${plainResult(result.data)}`, !result.data.up);
    else toast(`Could not check ${monitor.name} (error ${result.status}).`, true);
    refresh();
}

const actions = (monitor) => [
    el('button', { class: 'btn small', type: 'button', onclick: () => checkNow(monitor) }, 'Check now'),
    el('a', { class: 'btn small quiet', href: `/services/${monitor.id}` }, 'Open its page'),
];

function renderSelected() {
    const monitor = members.find((m) => m.id === selectedId);
    $('selected').replaceChildren(monitor
        ? serviceCard(monitor, latest.data.get(monitor.id), actions(monitor))
        : el('div', { class: 'empty' }, el('strong', {}, 'No service selected'), 'Click a planet to see how that service is doing.'));
}

async function update() {
    const [result, found] = await Promise.all([loadAll(30), api('GET', `/api/rooms/${id}`, undefined, { automatic: true })]);
    afterLoad(result);
    document.querySelector('.back').replaceChildren(icon('back'), 'Back to all rooms');
    if (!found.ok) {
        $('headline').className = 'headline down';
        $('headline-title').textContent = found.status === 404 ? 'This room does not exist' : 'Cannot load this room';
        $('headline-detail').textContent = found.status === 404 ? 'It may have been deleted.' : `The server answered ${found.status}.`;
        return;
    }
    if (!result.ok) return;
    const room = found.data;
    latest = result;
    members = result.monitors.filter((monitor) => room.monitorIds.includes(monitor.id));
    const state = (monitor) => stateOf(monitor, ((result.data.get(monitor.id) || {}).checks || [])[0]);

    $('room-name').textContent = room.name;
    document.title = document.title.replace(/^(\(\d+ down\) )?Room/, `$1${room.name}`);
    $('room-actions').replaceChildren(el('a', { class: 'btn', href: `/rooms?edit=${id}` }, 'Change this room'));

    const down = members.filter((monitor) => state(monitor) === 'DOWN');
    $('headline').className = 'headline ' + (!members.length ? '' : down.length ? 'down' : 'up');
    $('headline-title').textContent = !members.length ? 'This room is empty'
        : down.length ? `${down.length} of ${members.length} ${down.length === 1 ? 'services is' : 'services are'} down`
        : members.length === 1 ? 'Its service is working' : `All ${members.length} services are working`;
    $('headline-detail').textContent = !members.length ? 'Use “Change this room” to choose its services.'
        : down.length ? 'Down: ' + down.map((monitor) => monitor.name).join(', ') : 'Every service answered its last check.';

    if (orbit) {
        orbit.setServices(members.map((monitor) => {
            const last = ((result.data.get(monitor.id) || {}).checks || [])[0];
            return { id: monitor.id, name: monitor.name, intervalSeconds: monitor.intervalSeconds, state: state(monitor),
                detail: last ? plainResult(last) + (last.statusCode !== null ? ` · ${last.responseTimeMillis} ms` : '')
                    : 'Waiting for its first check' };
        }));
        orbit.setCaption(`${room.name}: ${$('headline-title').textContent}`);
    }
    for (const monitor of members) {
        ((result.data.get(monitor.id) || {}).checks || []).slice().reverse().forEach((check) => {
            const key = `${monitor.id}|${check.checkedAt}`;
            if (seenChecks.has(key)) return;
            seenChecks.add(key);
            if (!firstLoad && orbit) orbit.pulse(monitor.id, httpExchange(monitor, check));
        });
    }
    if (!members.some((m) => m.id === selectedId)) {
        const pick = down[0] || members[0];
        selectedId = pick ? pick.id : null;
        if (orbit) orbit.select(selectedId);
    }
    renderSelected();
    $('services').replaceChildren(...(members.length
        ? members.map((monitor) => serviceCard(monitor, result.data.get(monitor.id), actions(monitor)))
        : [el('div', { class: 'empty' }, el('strong', {}, 'No services in this room'),
            'Use “Change this room” to choose which services belong here.')]));
    firstLoad = false;
}

let refresh = () => {};
startOrbit().then(() => { refresh = poll(update, 3000); });

// Copyright (c) 2026 Sanad Hamad. All rights reserved. See LICENSE.
