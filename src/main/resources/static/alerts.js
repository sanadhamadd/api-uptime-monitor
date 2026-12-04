/* The Alerts page: every change between working and down, and how to be told about new ones. */
import { $, el, mountShell, loadAll, poll, afterLoad, computeAlerts, plainResult, dateTime, playCue, soundOn, desktopOn, HISTORY }
    from '/app.js';

mountShell();

async function update() {
    const result = await loadAll(HISTORY);
    afterLoad(result);
    if (!result.ok) return;
    const alerts = computeAlerts(result);
    $('timeline').replaceChildren(...(alerts.length
        ? alerts.slice(0, 60).map((alert) => el('li', { class: alert.down ? 'down' : 'up' },
            el('strong', {}, el('a', { href: `/services/${alert.monitor.id}` }, alert.monitor.name),
                alert.down ? ' stopped working' : ' is working again'),
            el('span', {}, `${dateTime(alert.at)} · ${plainResult(alert.check)}`),
            el('span', {}, alert.monitor.alertContact ? `Alert for: ${alert.monitor.alertContact}` : 'Nobody was named for this service')))
        : [el('li', { class: 'up' }, el('strong', {}, 'No alerts'), el('span', {}, 'Every service has stayed the way it was.'))]));
}

// Sound: made in the browser, off until it is switched on here.
const sound = $('sound');
sound.checked = soundOn();
sound.addEventListener('change', () => {
    localStorage.setItem('uptime-sound', sound.checked ? '1' : '0');
    if (sound.checked) playCue('up');
});
$('sound-test').addEventListener('click', () => {
    playCue('down');
    setTimeout(() => playCue('up'), 900);
});

// Desktop notifications: the browser asks for permission the first time.
const desktop = $('desktop');
const note = $('desktop-note');
function showDesktopState() {
    if (!('Notification' in window)) {
        desktop.disabled = true;
        note.textContent = 'This browser does not support desktop notifications.';
    } else if (Notification.permission === 'denied') {
        desktop.disabled = true;
        desktop.checked = false;
        note.textContent = 'Notifications are blocked for this page in the browser settings.';
    } else {
        desktop.checked = desktopOn();
        note.textContent = '';
    }
}
desktop.addEventListener('change', async () => {
    if (desktop.checked && Notification.permission !== 'granted') await Notification.requestPermission();
    localStorage.setItem('uptime-desktop', desktop.checked && Notification.permission === 'granted' ? '1' : '0');
    showDesktopState();
});
showDesktopState();

poll(update, 4000);

// Copyright (c) 2026 Sanad Hamad. All rights reserved. See LICENSE.
