/* The Services page: every watched service as a card, and the form to add or change one. */
import { $, el, api, mountShell, loadAll, poll, afterLoad, serviceCard, plainResult, toast } from '/app.js';

mountShell();

const form = $('service-form');
const field = (name) => form.elements.namedItem(name);
const FIELDS = ['name', 'url', 'intervalSeconds', 'expectedKeyword', 'alertContact'];
const params = new URLSearchParams(window.location.search);
let editingId = null;
let pendingEdit = params.get('edit') ? Number(params.get('edit')) : null;

function clearErrors() {
    document.querySelectorAll('.field-error').forEach((span) => { span.textContent = ''; });
    $('form-error').hidden = true;
}

function fill(values) {
    for (const name of FIELDS) {
        field(name).value = values[name] === null || values[name] === undefined ? '' : values[name];
    }
}

function openForm(monitor) {
    clearErrors();
    editingId = monitor ? monitor.id : null;
    if (monitor) fill(monitor);
    else form.reset();
    $('form-title').textContent = monitor ? `Change “${monitor.name}”` : 'Add a service';
    $('form-submit').textContent = monitor ? 'Save changes' : 'Add service';
    $('form-panel').hidden = false;
    $('form-panel').scrollIntoView({ behavior: 'smooth', block: 'start' });
    field('name').focus();
}

function closeForm() {
    editingId = null;
    form.reset();
    clearErrors();
    $('form-panel').hidden = true;
    window.history.replaceState(null, '', '/services');
}

async function submit(event) {
    event.preventDefault();
    clearErrors();
    const body = {
        name: field('name').value,
        url: field('url').value.trim(),
        intervalSeconds: Number(field('intervalSeconds').value),
        expectedKeyword: field('expectedKeyword').value || null,
        alertContact: field('alertContact').value || null,
    };
    const editing = editingId;
    const result = editing === null
        ? await api('POST', '/api/monitors', body)
        : await api('PUT', `/api/monitors/${editing}`, body);
    if (result.ok) {
        toast(editing === null
            ? `Added “${result.data.name}”. Its first check runs within a second.`
            : `Saved “${result.data.name}”.`);
        closeForm();
        refresh();
        return;
    }
    // The server explains what is wrong; show its words next to each field.
    const problem = result.data || {};
    if (problem.errors) {
        document.querySelectorAll('.field-error').forEach((span) => {
            if (problem.errors[span.dataset.for]) span.textContent = problem.errors[span.dataset.for];
        });
    }
    $('form-error').textContent = `The server refused this (error ${result.status}): ${problem.detail || result.text || 'no answer'}`;
    $('form-error').hidden = false;
}

async function checkNow(monitor) {
    const result = await api('POST', `/api/monitors/${monitor.id}/check`);
    if (result.ok) toast(`${monitor.name}: ${plainResult(result.data)}`, !result.data.up);
    else toast(`Could not check ${monitor.name} (error ${result.status}).`, true);
    refresh();
}

async function remove(monitor) {
    if (!window.confirm(`Stop watching “${monitor.name}”? Its history is deleted too.`)) return;
    const result = await api('DELETE', `/api/monitors/${monitor.id}`);
    toast(result.ok ? `Stopped watching ${monitor.name}.` : `Could not delete ${monitor.name} (error ${result.status}).`, !result.ok);
    if (editingId === monitor.id) closeForm();
    refresh();
}

async function update() {
    const result = await loadAll(30);
    afterLoad(result);
    if (!result.ok) return;
    if (pendingEdit !== null) {
        const monitor = result.monitors.find((m) => m.id === pendingEdit);
        pendingEdit = null;
        if (monitor) openForm(monitor);
    }
    $('services').replaceChildren(...(result.monitors.length
        ? result.monitors.map((monitor) => serviceCard(monitor, result.data.get(monitor.id), [
            el('button', { class: 'btn small', type: 'button', onclick: () => checkNow(monitor) }, 'Check now'),
            el('a', { class: 'btn small quiet', href: `/services/${monitor.id}` }, 'Open'),
            el('button', { class: 'btn small quiet', type: 'button', onclick: () => openForm(monitor) }, 'Change'),
            el('button', { class: 'btn small quiet danger', type: 'button', onclick: () => remove(monitor) }, 'Delete'),
        ]))
        : [el('div', { class: 'empty' }, el('strong', {}, 'Add your first service'),
            'Give the app a web address and it starts checking it straight away.')]));
}

// Examples that each show one case, all answered by this application itself.
const here = window.location.origin;
const EXAMPLES = [
    ['A page that works', { name: 'Rooms page', url: `${here}/rooms`, intervalSeconds: 30,
        expectedKeyword: 'Rooms', alertContact: 'you@example.com' }],
    ['A page that does not exist', { name: 'Old page', url: `${here}/old-page`, intervalSeconds: 30,
        expectedKeyword: '', alertContact: 'Web team' }],
    ['A page with the wrong text', { name: 'Greeting', url: `${here}/hello`, intervalSeconds: 30,
        expectedKeyword: 'Goodbye', alertContact: '' }],
    ['An address the app refuses', { name: 'With a password', url: 'https://admin:secret@example.com/',
        intervalSeconds: 60, expectedKeyword: '', alertContact: '' }],
    ['A form with mistakes', { name: '', url: 'example.com', intervalSeconds: 1, expectedKeyword: '', alertContact: '' }],
];
$('examples').replaceChildren(...EXAMPLES.map(([label, values]) =>
    el('button', { class: 'chip', type: 'button', onclick: () => { clearErrors(); fill(values); } }, label)));

form.addEventListener('submit', submit);
$('form-cancel').addEventListener('click', closeForm);
$('add-button').addEventListener('click', () => openForm(null));
if (params.get('add')) openForm(null);

const refresh = poll(update, 4000);

// Copyright (c) 2026 Sanad Hamad. All rights reserved. See LICENSE.
