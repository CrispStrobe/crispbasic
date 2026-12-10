// SPDX-License-Identifier: BSD-3-Clause
import {createWasmSession, createWebAudioSoundPlayer} from '../../../browser.mjs';
import {germanStarterSource} from '../../../scripts/electron-starter-locale.mjs';
import {createScreen} from './screen.mjs';

const $ = selector => document.querySelector(selector);
const canvas = $('canvas'), activity = $('#activity'), start = $('#start'), stop = $('#stop');
const language = $('#language'), status = $('#status'), entry = $('#entry'), form = $('#send');
const offline = $('#offline') ? JSON.parse($('#offline').textContent) : null;
const url = new URL(location.href);
let de = url.searchParams.get('lang') === 'de';
let wide = false, guide = false;
let listing, current, cards, programs, audio, running;
const tr = (english, german) => de ? german : english;
async function load(path) {
    if (offline) return offline.files[path];
    const response = await fetch('../' + path);
    if (!response.ok) throw Error(path + ' (' + response.status + ')');
    return path.endsWith('.json') ? response.json() : response.text();
}
function failure(error) {
    status.textContent = error.message || String(error);
}
const codes = {ArrowLeft: 136, ArrowRight: 137, ArrowDown: 138, ArrowUp: 139, Enter: 13, Tab: 9, Backspace: 8, Delete: 127};
function key(value) {
    if (!running || !form.hidden) return;
    const c = codes[value] ?? (value.length === 1 ? value.charCodeAt(0) : 0);
    if (!c || c > 255) return;
    try { running.writeInput(String.fromCharCode(c)); }
    catch (error) { failure(error); return false; }
    if (current.id === 'piano') {
        if (guide) guide = false;
        else if (value === '?') guide = true;
        else if (value === 'Tab') { wide = !wide; keypad('piano'); }
    }
    return true;
}
canvas.addEventListener('keydown', event => {
    if (event.shiftKey && event.key === 'Tab') return;
    if (event.altKey || event.ctrlKey || event.metaKey || event.isComposing) return;
    if (event.key === 'Escape') { stop.click(); return; }
    if (key(event.key)) event.preventDefault();
});
// The on-screen instrument uses the same key identifiers as the BASIC
// keyboard drawing. Black keys take precedence over the underlying whites.
canvas.addEventListener('pointerdown', event => {
    if (!running || current.id !== 'piano' || guide) return;
    const box = canvas.getBoundingClientRect();
    const x = (event.clientX - box.left) * 1280 / box.width - (wide ? 80 : 128);
    const y = 1024 - (event.clientY - box.top) * 1024 / box.height;
    if (y < 100 || y > 364) return;
    const width = wide ? 112 : 128;
    const white = wide ? 'ZXCVBNM,./' : 'ASDFGHJK';
    const black = wide ? 'S FG JKL :' : 'WE TYU  ';
    const edge = Math.round(x / width);
    const sharp = black[edge - 1];
    if (sharp && sharp !== ' ' && y >= 228 && Math.abs(edge * width - x) <= 36) key(sharp);
    else if (x >= 0 && x < white.length * width) key(white[Math.floor(x / width)]);
});
function showLine(optional) {
    form.hidden = false;
    $('#pad').hidden = true;
    $('#dismiss').hidden = !optional;
    entry.focus();
}
function closeLine() {
    form.hidden = true;
    $('#pad').hidden = false;
    entry.value = '';
    canvas.focus();
}
$('#dismiss').onclick = closeLine;
entry.onkeydown = e => {
    if (e.key !== 'Escape') return;
    if ($('#dismiss').hidden) stop.click();
    else closeLine();
};
form.onsubmit = event => {
    event.preventDefault();
    if (!running) return;
    try {
        running.writeInput(entry.value + '\r');
        closeLine();
    } catch (error) { failure(error); }
};
function keypad(id) {
    if (!running) { $('#pad').replaceChildren(); return; }
    const sets = {
        piano: (wide ? 'ZSXCFVGBNJMK,L./:OP' : 'AWSEDFTGYHUJKNP') + '842+-?0', gomoku: '12THVURFCDO', bugzap: 'BZXCH123PR',
        marslander: 'TSVZX0BNHPR', dodgems: 'TIOK123456789PHR', solver: '1234567890TBECPGNHXRU',
        sketch: '123456780DFLBOPXHCUY+-', rivergame: '0FCGBHTUX', clock: '1234', biorhythms: '1230ZJHR',
        patterns: '0123456789VMCPNRX', island: '123ATBP', planets: '12VGP', message: 'B', bye: 'N',
        greeter: 'GNSTMFAY0123', keyboard: '123456LR'
    };
    const keys = [...(sets[id] || ''), ...Object.keys(codes).slice(0,4), ' ', 'Enter', 'Tab', 'Backspace', 'Q'];
    const labels = {ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→',
        ' ': tr('Space','Leer'), Backspace: '⌫'};
    $('#pad').replaceChildren(...keys.map(value => {
        const button = document.createElement('button');
        button.textContent = labels[value] || value;
        button.onclick = () => { if (key(value)) canvas.focus(); };
        return button;
    }));
    if (['solver', 'turtle', 'greeter', 'keyboard'].includes(id)) {
        const type = document.createElement('button');
        type.textContent = tr('Type…', 'Tippen…');
        type.id = 'type';
        type.onclick = () => showLine(true);
        $('#pad').prepend(type);
    }
}
function controls() {
    stop.disabled = !running;
    editorState();
    activity.disabled = language.disabled = $('#prev').disabled = $('#next').disabled = !!running;
    $('#prev').setAttribute('aria-label', tr('Previous activity','Vorheriges Programm'));
    $('#next').setAttribute('aria-label', tr('Next activity','Nächstes Programm'));
    $('#dismiss').setAttribute('aria-label', tr('Cancel','Abbrechen'));
    progress();
    examples(current.id);
    keypad(current.id);
}
const editor = $('#listing'), drafts = new Map();
let original = '';
function edition() { return (de ? 'de-' : 'en-') + current.id; }
function editorState() {
    const changed = drafts.has(edition());
    editor.readOnly = !!running || !original;
    $('#edits').textContent = changed ? tr('· edited', '· geändert') : '';
    $('#test').disabled = start.disabled = !!running || !listing.trim();
    $('#download').disabled = !listing;
    $('#restore').disabled = !!running || !changed || !original;
    $('#position').textContent = tr('Line ', 'Zeile ') + editor.value.slice(0, editor.selectionStart).split('\n').length;
}
editor.oninput = () => {
    listing = editor.value;
    if (listing === original) drafts.delete(edition());
    else drafts.set(edition(), listing);
    editorState();
};
editor.onkeyup = editor.onclick = editorState;
$('#test').onclick = () => start.click();
$('#restore').onclick = () => {
    if (!confirm(tr('Discard the edits for this edition?', 'Änderungen dieser Fassung verwerfen?'))) return;
    editor.value = original;
    editor.oninput();
};
$('#download').onclick = () => {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([listing], {type: 'text/plain;charset=utf-8'}));
    link.download = edition() + '.bas';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
};
function locate(error) {
    const line = error?.line;
    if (!Number.isInteger(line) || line < 1) return;
    $('#editor').open = true;
    const lines = listing.split('\n');
    const offset = lines.slice(0, line - 1).reduce((sum, text) => sum + text.length + 1, 0);
    editor.focus();
    editor.setSelectionRange(offset, offset + (lines[line - 1]?.length || 0));
    editor.scrollTop = Math.max(line - 4, 0) * parseFloat(getComputedStyle(editor).lineHeight);
}
const visits = new Set();
function progress() {
    $('#progress').textContent = (activity.selectedIndex + 1) + ' / ' + programs.length + ' · ' +
        visits.size + tr(' visited', ' besucht');
}
function turn(delta) {
    activity.selectedIndex = (activity.selectedIndex + delta + programs.length) % programs.length;
    select();
}
$('#prev').onclick = () => turn(-1);
$('#next').onclick = () => turn(1);
function examples(id) {
    const panel = $('#prompts');
    panel.hidden = !['solver', 'turtle'].includes(id);
    if (panel.hidden) return;
    const maze = id === 'solver';
    panel.querySelector('summary').textContent = maze ? tr('Try the robot', 'Roboter testen') : tr('Create a shape', 'Figur gestalten');
    panel.querySelector('p').textContent = maze ?
        tr('Press Enter in the editor. Send one line at a time. Space closes LAB.',
           'Im Editor Enter drücken. Zeilen einzeln senden. Leer schließt LAB.') :
        tr('Send these lines in order. Edit a command before sending to change the picture.',
           'Sende diese Zeilen nacheinander. Ändere vor dem Senden einen Wert und beobachte das Bild.');
    const commands = maze ? ['BIG 2', 'LAB', 'RULE BEST', 'STEP', 'GO'] :
        ['TO BOX REPEAT 4 [F N; R 90]', 'DO BOX 120', 'R 45; INK 3; DO BOX 85', 'EDIT BOX'];
    panel.querySelector('div').replaceChildren(...commands.map(command => {
        const button = document.createElement('button');
        button.textContent = command;
        button.disabled = !running;
        button.onclick = () => { showLine(true); entry.value = command; entry.select(); };
        return button;
    }));
}
let request = 0;
async function select() {
    const version = ++request;
    const id = activity.value;
    current = programs.find(program => program.id === id);
    const card = de ? cards[id] : current;
    original = listing = editor.value = '';
    controls();
    document.documentElement.lang = de ? 'de' : 'en';
    $('#cover').hidden = false;
    $('#cover strong').textContent = id.toUpperCase();
    $('#cover span').textContent = tr('Press Start to play','Mit Start geht es los');
    $('#title').textContent = card.summary;
    $('#choose').textContent = tr('Activity', 'Programm');
    $('#keys').textContent = card.controls;
    $('#tip').textContent = card.try;
    $('#sourceLabel').textContent = tr('Edit BASIC', 'BASIC bearbeiten');
    $('#draftNote').textContent = tr('Start runs your changes. Drafts stay separate by activity and language until you reload. Save a copy to keep them.',
        'Start führt den geänderten Code aus. Entwürfe bleiben je Programm und Sprache bis zum Neuladen erhalten. Sichere eine Kopie zum Behalten.');
    $('#test').textContent = tr('Run', 'Ausführen');
    $('#download').textContent = tr('Save .bas', '.bas speichern');
    $('#restore').textContent = tr('Restore', 'Zurücksetzen');
    $('#warning').textContent = '';
    language.textContent = de ? 'English' : 'Deutsch';
    canvas.setAttribute('aria-label', id.toUpperCase() + ' · ' + card.controls);
    entry.setAttribute('aria-label', tr('Enter a line', 'Zeile eingeben'));
    status.textContent = tr('Loading…','Lädt…');
    try {
        const [source, dictionary] = await Promise.all([load(id + '.bas'), de && load('de/' + id + '.json')]);
        if (version !== request) return;
        original = de ? germanStarterSource(source, id, dictionary, programs, cards) : source;
        listing = editor.value = drafts.get(edition()) ?? original;
        url.searchParams.set('lang', de ? 'de' : 'en');
        url.searchParams.set('activity', id);
        if (location.protocol === 'http:' || location.protocol === 'https:') history.replaceState(null, '', url);
        status.textContent = tr('Ready. Esc stops a running program.', 'Bereit. Esc beendet das Programm.');
        controls();
    } catch (error) { if (version === request) failure(error); }
}
start.onclick = async () => {
    if (running || !listing) return;
    wide = guide = false;
    const screen = createScreen(canvas);
    $('#cover').hidden = true;
    $('#warning').textContent = '';
    status.textContent = tr('Playing · click the screen to type', 'Aktiv · zum Tippen ins Bild klicken');
    let sound = false;
    try {
        audio ??= new AudioContext();
        audio.resume().catch(failure);
        sound = createWebAudioSoundPlayer({audioContext: audio});
    } catch { $('#warning').textContent = tr('Sound unavailable','Kein Ton verfügbar'); }
    const session = createWasmSession({...offline?.runtime, sound, timeoutMs: 600000, maxOutputBytes: 32 << 20, onEvent(event) {
        if (running !== session) return;
        if (event.type === 'output') {
            screen.write(event.bytes);
            if (screen.unsupported.size) $('#warning').textContent = tr('Unsupported graphics · ', 'Grafik fehlt · ') +
                [...screen.unsupported].join(', ');
        } else if (event.type === 'input' && event.method === 'line') {
            showLine(false);
        }
    }});
    running = session;
    controls();
    canvas.focus();
    try {
        const result = await session.run(listing, {filename: current.file, interactive: true});
        if (result.status === 'completed') visits.add(current.id);
        locate(result.error);
        status.textContent = result.error?.message || ({
            completed: tr('Finished', 'Fertig'), cancelled: tr('Stopped','Gestoppt'),
            timeout: tr('10 minute limit reached','10 Minuten erreicht'),
            'output-limit': tr('Display limit reached', 'Ausgabelimit erreicht')
        })[result.status] || result.status;
    } catch (error) { failure(error); locate(error); }
    finally {
        running = null;
        $('#pad').hidden = false;
        form.hidden = true;
        entry.value = '';
        if (sound) sound.stop();
        await session.dispose();
        controls();
    }
};
stop.onclick = () => running?.cancel();
activity.onchange = select;
language.disabled = true;
language.onclick = () => { de = !de; select(); };
try {
    if (offline) {
        $('#credits').hidden = false;
        $('#credits pre').textContent = offline.notices;
    }
    const [manifest, german] = await Promise.all([load('manifest.json'), load('de/activities.json')]);
    cards = german;
    // CHAIN needs native file access. Each standalone run gets a new worker.
    programs = manifest.programs.filter(program => program.id !== 'intro');
    for (const {id} of programs) activity.add(new Option(id.toUpperCase(), id));
    activity.value = url.searchParams.get('activity') || 'piano';
    if (!activity.value) activity.value = 'piano';
    await select();
} catch (error) { failure(error); }
