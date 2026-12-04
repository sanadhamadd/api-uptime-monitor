/* The Rooms page: groups of services, and the form to create or change a group. */
import { $, el, api, mountShell, loadAll, poll, afterLoad, stateOf, toast, STATE_LABEL } from '/app.js';

mountShell();

const form = $('room-form');
const params = new URLSearchParams(window.location.search);
let editingId = null;
let pendingEdit = params.get('edit') ? Number(params.get('edit')) : null;
let latest = { monitors: [], data: new Map() };
let rooms = [];

function clearErrors() {
    document.querySelectorAll('.field-error').forEach((span) => { span.textContent = ''; });
    $('form-error').hidden = true;
}

/** One tick box per service, ticked for the ones already in the room. */
function drawChoices(chosen) {
    $('choices').replaceChildren(...(latest.monitors.length
        ? latest.monitors.map((monitor) => {
            const state = stateOf(monitor, ((latest.data.get(monitor.id) || {}).checks || [])[0]);
            return el('label', { class: 'check-row' },
                el('input', { type: 'checkbox', name: 'monitor', value: monitor.id, checked: chosen.includes(monitor.id) }),
                el('i', { class: 'dot ' + state }), monitor.name,
                el('span', { class: 'muted small' }, STATE_LABEL[state]));
        })
        : [el('p', { class: 'muted' }, 'There are no services yet. Add one on the Services page first.')]));
}

function openForm(room) {
    clearErrors();
    editingId = room ? room.id : null;
    form.elements.namedItem('name').value = room ? room.name : '';
    drawChoices(room ? room.monitorIds : []);
    $('form-title').textContent = room ? `Change “${room.name}”` : 'Create a room';
    $('form-submit').textContent = room ? 'Save changes' : 'Create room';
    $('form-panel').hidden = false;
    $('form-panel').scrollIntoView({ behavior: 'smooth', block: 'start' });
    form.elements.namedItem('name').focus();
}

function closeForm() {
    editingId = null;
    form.reset();
    clearErrors();
    $('form-panel').hidden = true;
    window.history.replaceState(null, '', '/rooms');
}

async function submit(event) {
    event.preventDefault();
    clearErrors();
    const body = {
        name: form.elements.namedItem('name').value,
        monitorIds: [...form.querySelectorAll('input[name="monitor"]:checked')].map((box) => Number(box.value)),
    };
    const editing = editingId;
    const result = editing === null ? await api('POST', '/api/rooms', body) : await api('PUT', `/api/rooms/${editing}`, body);
    if (result.ok) {
        toast(editing === null ? `Created the room “${result.data.name}”.` : `Saved “${result.data.name}”.`);
        closeForm();
        refresh();
        return;
    }
    const problem = result.data || {};
    if (problem.errors && problem.errors.name) {
        document.querySelector('.field-error[data-for="name"]').textContent = problem.errors.name;
    }
    $('form-error').textContent = `The server refused this (error ${result.status}): ${problem.detail || result.text || 'no answer'}`;
    $('form-error').hidden = false;
}

async function remove(room) {
    if (!window.confirm(`Delete the room “${room.name}”? Its services are kept.`)) return;
    const result = await api('DELETE', `/api/rooms/${room.id}`);
    toast(result.ok ? `Deleted the room ${room.name}.` : `Could not delete it (error ${result.status}).`, !result.ok);
    refresh();
}

function roomCard(room) {
    const members = latest.monitors.filter((monitor) => room.monitorIds.includes(monitor.id));
    const states = members.map((monitor) => stateOf(monitor, ((latest.data.get(monitor.id) || {}).checks || [])[0]));
    const down = states.filter((state) => state === 'DOWN').length;
    const summary = !members.length ? 'No services in this room yet'
        : down ? `${down} of ${members.length} down`
        : `${members.length === 1 ? 'Its service is' : `All ${members.length} services are`} working`;
    return el('article', { class: 'room' },
        el('div', { class: 'service-head' },
            el('h3', {}, el('a', { href: `/rooms/${room.id}` }, room.name)),
            el('span', { class: 'pill ' + (down ? 'DOWN' : members.length ? 'UP' : '') }, summary)),
        el('div', { class: 'room-dots' }, members.map((monitor, index) =>
            el('i', { class: 'dot ' + states[index], title: `${monitor.name}: ${STATE_LABEL[states[index]]}` }))),
        el('p', { class: 'room-names' }, members.map((monitor) => monitor.name).join(' · ') || 'Use “Change” to add services.'),
        el('div', { class: 'actions' },
            el('a', { class: 'btn small primary', href: `/rooms/${room.id}` }, 'Open in 3D'),
            el('button', { class: 'btn small quiet', type: 'button', onclick: () => openForm(room) }, 'Change'),
            el('button', { class: 'btn small quiet danger', type: 'button', onclick: () => remove(room) }, 'Delete')));
}

async function update() {
    const [result, list] = await Promise.all([loadAll(30), api('GET', '/api/rooms', undefined, { automatic: true })]);
    afterLoad(result);
    if (!result.ok || !list.ok) return;
    latest = result;
    rooms = list.data;
    if (pendingEdit !== null) {
        const room = rooms.find((r) => r.id === pendingEdit);
        pendingEdit = null;
        if (room) openForm(room);
    }
    $('rooms').replaceChildren(...(rooms.length
        ? rooms.map(roomCard)
        : [el('div', { class: 'empty' }, el('strong', {}, 'Create your first room'),
            'Group the services that belong together, then watch them as one.')]));
}

form.addEventListener('submit', submit);
$('form-cancel').addEventListener('click', closeForm);
$('add-button').addEventListener('click', () => openForm(null));

const refresh = poll(update, 4000);

// Copyright (c) 2026 Sanad Hamad. All rights reserved. See LICENSE.
