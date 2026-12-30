const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');

const read = (name) => fs.readFileSync(path.join(__dirname, name), 'utf8');
const hostScript = read('rosco_anfitrion.html').match(/<script>([\s\S]*?)<\/script>/)[1];
const validationContext = vm.createContext({});
vm.runInContext(
    hostScript.slice(hostScript.indexOf('const letters'), hostScript.indexOf('const selects'))
    + hostScript.slice(hostScript.indexOf('function validate('), hostScript.indexOf('function render(')),
    validationContext
);
const data = JSON.parse(read('rosco_sobres.json'));

test('Los veinte sobres tienen 25 preguntas válidas en el orden del rosco', () => {
    const result = validationContext.validate(data);
    assert.equal(result.length, 20);
    assert.equal(result.reduce((total, envelope) => total + envelope.preguntas.length, 0), 500);
});

test('El anfitrión rechaza sobres duplicados, preguntas incompletas y respuestas incompatibles', () => {
    for (const mutate of [
        (copy) => { copy.sobres[1].numero = 1; },
        (copy) => { copy.sobres = copy.sobres.slice(0, 10); },
        (copy) => { copy.sobres[19].numero = 21; },
        (copy) => { copy.sobres[0].preguntas.pop(); },
        (copy) => { copy.sobres[0].preguntas[0].respuesta = 'Incorrecta'; },
        (copy) => { copy.sobres[0].preguntas[0].tipo = 'otro'; }
    ]) {
        const copy = structuredClone(data);
        mutate(copy);
        assert.throws(() => validationContext.validate(copy));
    }
});

test('El JSON pegado se valida y un error conserva los sobres anteriores', () => {
    let handler;
    let applied = 0;
    const errors = [];
    const input = { value: JSON.stringify(data) };
    const file = { value: 'anterior.json' };
    const status = { textContent: '' };
    const context = vm.createContext({
        document: { getElementById: (id) => ({
            'load-pasted-json': { addEventListener: (_, callback) => { handler = callback; } },
            'json-paste': input,
            'json-file': file
        })[id] },
        console: { error: (...args) => errors.push(args) },
        status,
        envelopes: [],
        loadRevision: 0,
        validate: validationContext.validate,
        applyEnvelopes: (value) => { applied++; context.envelopes = value; },
        showError: (error) => { throw error; }
    });
    vm.runInContext(
        hostScript.slice(hostScript.indexOf("document.getElementById('load-pasted-json').addEventListener"),
            hostScript.indexOf("document.getElementById('json-file').addEventListener")),
        context
    );
    handler();
    assert.equal(applied, 1);
    assert.equal(context.envelopes.length, 20);
    assert.equal(file.value, '');

    input.value = '{"sobres":';
    handler();
    assert.equal(applied, 1);
    assert.match(status.textContent, /no es un JSON válido.*Se conservan los sobres anteriores/);
    const invalid = structuredClone(data);
    invalid.sobres[1].numero = 1;
    input.value = JSON.stringify(invalid);
    handler();
    assert.equal(applied, 1);
    assert.match(status.textContent, /números de sobre.*Se conservan los sobres anteriores/);
    assert.equal(errors.length, 2);
});

test('El aviso por JSON inválido permanece mientras llegan actualizaciones del tablero', () => {
    let messageHandler;
    const opener = {};
    const status = { textContent: '' };
    const elements = {};
    const context = vm.createContext({
        window: { opener, addEventListener: (_, callback) => { messageHandler = callback; } },
        location: { protocol: 'file:' },
        document: { getElementById: (id) => {
            if (!elements[id]) elements[id] = { classList: { add: () => {}, remove: () => {} }, textContent: '' };
            return elements[id];
        } },
        status,
        envelopes: [data.sobres[0]],
        liveState: null,
        clockPulse: null,
        renderLive: () => {},
        renderClocks: () => {}
    });
    vm.runInContext(
        hostScript.slice(hostScript.indexOf("window.addEventListener('message'"), hostScript.indexOf("answerControls.forEach((button) => button.addEventListener")),
        context
    );
    const event = { source: opener, data: { source: 'rosco-tablero', type: 'state', state: { active: false } } };
    messageHandler(event);
    assert.match(status.textContent, /sobres cargados/);
    status.textContent = 'El texto no es un JSON válido.';
    messageHandler(event);
    assert.equal(status.textContent, 'El texto no es un JSON válido.');
});

test('Las cargas anteriores no reemplazan un JSON pegado después', async () => {
    let resolveFetch;
    let resolveFile;
    let fileHandler;
    const loaded = [];
    const errors = [];
    const context = vm.createContext({
        location: { protocol: 'https:' },
        document: { getElementById: () => ({ addEventListener: (_, callback) => { fileHandler = callback; } }) },
        fetch: () => new Promise((resolve) => { resolveFetch = resolve; }),
        loadData: (value) => loaded.push(value),
        showError: (error) => errors.push(error),
        loadRevision: 0,
        status: {}
    });
    vm.runInContext(
        hostScript.slice(hostScript.indexOf("document.getElementById('json-file').addEventListener"),
            hostScript.indexOf('        loadQuestions();')),
        context
    );
    const pendingFetch = context.loadQuestions();
    const pendingFile = fileHandler({ target: { files: [{ text: () => new Promise((resolve) => { resolveFile = resolve; }) }] } });
    context.loadRevision += 1;
    resolveFile(JSON.stringify(data));
    resolveFetch({ ok: true, json: async () => data });
    await Promise.all([pendingFile, pendingFetch]);
    assert.deepEqual(loaded, []);
    assert.deepEqual(errors, []);
});

test('El sorteo anima ambos sobres sin repetirlos y espera a que se revelen', () => {
    const script = read('rosco_doble_con_relojes.html').match(/<script>([\s\S]*?)<\/script>/)[1];
    for (const random of [0, 0.999999]) {
        for (const first of ['A', 'B']) {
            const timers = new Map();
            let nextTimer = 0;
            const elements = Object.fromEntries(['draw-a', 'draw-b', 'start-button', 'draw-status']
                .map((id) => [id, {
                    disabled: id === 'start-button', textContent: '',
                    classList: { add: () => {}, remove: () => {} }
                }]));
            const context = vm.createContext({
                document: { getElementById: (id) => elements[id] },
                Math: { random: () => random, floor: Math.floor },
                setTimeout: (callback) => { const id = ++nextTimer; timers.set(id, callback); return id; },
                clearTimeout: (id) => timers.delete(id)
            });
            vm.runInContext(script.slice(script.indexOf('const envelopes'), script.indexOf('// Construye las 25 letras')), context);
            vm.runInContext(script.slice(script.indexOf('function startGame('), script.indexOf('// Cada reloj controla')), context);
            const second = first === 'A' ? 'B' : 'A';
            context.drawEnvelope(first);
            assert.equal(elements['start-button'].disabled, true);
            assert.match(elements[`draw-${first.toLowerCase()}`].textContent, /Sorteando/);
            const chosen = vm.runInContext(`envelopes.${first}`, context);
            assert.equal(chosen, random === 0 ? 1 : 20);
            context.drawEnvelope(first);
            assert.equal(timers.size, 1);
            context.drawEnvelope(second);
            const other = vm.runInContext(`envelopes.${second}`, context);
            assert.ok(other >= 1 && other <= 20);
            assert.notEqual(chosen, other);
            context.startGame();
            assert.equal(elements['start-button'].disabled, true);
            const finish = (id) => { const callback = timers.get(id); timers.delete(id); callback(); };
            finish(2);
            assert.equal(elements['start-button'].disabled, true);
            assert.match(elements[`draw-${second.toLowerCase()}`].textContent, new RegExp(`Sobre ${other}$`));
            finish(1);
            assert.equal(elements['start-button'].disabled, false);
            assert.match(elements[`draw-${first.toLowerCase()}`].textContent, new RegExp(`Sobre ${chosen}$`));
            context.resetEnvelopeDraw();
            assert.equal(vm.runInContext('envelopes.A === null && envelopes.B === null', context), true);
            assert.equal(elements['draw-a'].disabled, false);
            assert.equal(elements['draw-b'].disabled, false);
            assert.equal(elements['start-button'].disabled, true);
            context.drawEnvelope(first);
            assert.equal(timers.size, 1);
            context.resetEnvelopeDraw();
            assert.equal(timers.size, 0);
            assert.equal(elements[`draw-${first.toLowerCase()}`].textContent, `Sortear · Equipo ${first}`);
        }
    }
});

test('Reiniciar conserva el juego al cancelar y lo reinicia al confirmar', () => {
    const script = read('rosco_doble_con_relojes.html').match(/<script>([\s\S]*?)<\/script>/)[1];
    for (const confirmed of [false, true]) {
        const calls = [];
        const context = vm.createContext({
            confirm: (message) => { calls.push('confirm'); assert.match(message, /reiniciar/i); return confirmed; },
            stopTimerLoop: () => calls.push('stopTimerLoop'),
            resetRoscos: () => calls.push('resetRoscos'),
            updateUI: () => calls.push('updateUI')
        });
        vm.runInContext(`
            let initialMs = 120000, remainingMsA = 10000, remainingMsB = 20000;
            let lastBeepSecondA = 1, lastBeepSecondB = 2, currentState = 1;
            let gameId = 10;
            ${script.slice(script.indexOf('function resetGame('), script.indexOf('// Vuelve a la pantalla de configuración'))}
        `, context);
        context.resetGame({ stopPropagation: () => calls.push('stopPropagation') });
        assert.deepEqual(calls, confirmed
            ? ['stopPropagation', 'confirm', 'stopTimerLoop', 'resetRoscos', 'updateUI']
            : ['stopPropagation', 'confirm']);
        assert.deepEqual(
            Array.from(vm.runInContext('[remainingMsA, remainingMsB, lastBeepSecondA, lastBeepSecondB, currentState, gameId]', context)),
            confirmed ? [120000, 120000, null, null, 0, 11] : [10000, 20000, 1, 2, 1, 10]
        );
    }
});

test('La navegación cambia la posición entre letras pendientes y saltea las respondidas', () => {
    const script = read('rosco_doble_con_relojes.html').match(/<script>([\s\S]*?)<\/script>/)[1];
    const start = script.indexOf('function currentLetterIndex(');
    const end = script.indexOf('function activePlayer()', start);
    const context = vm.createContext({
        roscos: {
            A: {
                buttons: ['0', '2', '1', '3', '0'].map((state) => ({ dataset: { state } })),
                next: 0
            }
        },
        updateUI: () => {}
    });
    vm.runInContext(script.slice(start, end), context);

    assert.equal(context.currentLetterIndex('A'), 0);
    context.moveCurrentLetter('A', -1);
    assert.equal(context.currentLetterIndex('A'), 4);
    context.moveCurrentLetter('A', 1);
    assert.equal(context.currentLetterIndex('A'), 0);
    context.moveCurrentLetter('A', 1);
    assert.equal(context.currentLetterIndex('A'), 2);
});

test('El tablero sincroniza la letra y rechaza respuestas ajenas o desactualizadas', () => {
    const script = read('rosco_doble_con_relojes.html').match(/<script>([\s\S]*?)<\/script>/)[1];
    const messages = [];
    const answers = [];
    const clockTaps = [];
    const moves = [];
    const resets = [];
    let playing = true;
    const host = { closed: false, postMessage: (message) => messages.push(message) };
    const context = vm.createContext({
        document: { getElementById: () => ({}) },
        location: { protocol: 'file:', origin: 'null' },
        gameScreen: { classList: { contains: () => !playing } },
        teamLabelA: { textContent: 'Azul' },
        teamLabelB: { textContent: 'Rojo' },
        statusA: { textContent: 'Corriendo' },
        statusB: { textContent: 'En espera' },
        remainingMsA: 120000,
        remainingMsB: 90000,
        formatTime: (ms) => (ms / 1000).toFixed(1),
        ROSCO_LETTERS: ['A', 'B'],
        currentState: 1,
        currentLetterIndex: () => 0,
        activePlayer: () => context.currentState === 1 ? 'A' : null,
        answerCurrentLetter: (answer) => answers.push(answer),
        handleClockTap: (player) => clockTaps.push(player),
        moveCurrentLetter: (player, direction) => moves.push([player, direction]),
        resetGameState: () => { resets.push('reset'); vm.runInContext('gameId += 1', context); },
        tickTimer: () => {},
        host
    });
    vm.runInContext(script.slice(script.indexOf('const envelopes'), script.indexOf('function drawEnvelope(')), context);
    vm.runInContext('hostWindow = host; envelopes.A = 3; envelopes.B = 7;', context);
    context.sendHostState();
    context.sendHostState();
    assert.equal(messages.length, 1);
    assert.equal(messages[0].state.team, 'Azul');
    assert.equal(messages[0].state.envelope, 3);
    assert.equal(messages[0].state.letter, 'A');
    assert.equal(messages[0].state.clocks.A.time, '120.0');
    assert.equal(messages[0].state.clocks.B.time, '90.0');

    const request = { source: 'rosco-anfitrion', type: 'answer', player: 'A', envelope: 3, index: 0, answer: 2 };
    context.handleHostMessage({ source: {}, data: request });
    context.handleHostMessage({ source: host, data: { ...request, index: 1 } });
    context.handleHostMessage({ source: host, data: { ...request, answer: 4 } });
    assert.deepEqual(answers, []);
    context.handleHostMessage({ source: host, data: request });
    assert.deepEqual(answers, [2]);
    context.currentState = 2;
    context.handleHostMessage({ source: host, data: request });
    assert.deepEqual(answers, [2]);

    const clockRequest = { source: 'rosco-anfitrion', type: 'clock', player: 'B', clockState: 2 };
    context.handleHostMessage({ source: {}, data: clockRequest });
    context.handleHostMessage({ source: host, data: { ...clockRequest, clockState: 1 } });
    context.handleHostMessage({ source: host, data: { ...clockRequest, player: 'C' } });
    assert.deepEqual(clockTaps, []);
    context.handleHostMessage({ source: host, data: clockRequest });
    assert.deepEqual(clockTaps, ['B']);
    context.remainingMsB = 0;
    context.handleHostMessage({ source: host, data: clockRequest });
    assert.deepEqual(clockTaps, ['B']);

    const move = { source: 'rosco-anfitrion', type: 'navigate', player: 'A', envelope: 3, index: 0, clockState: 2, direction: -1 };
    context.handleHostMessage({ source: {}, data: move });
    for (const change of [{ direction: 0 }, { direction: '1' }, { index: 1 }, { player: 'B' }, { clockState: 1 }]) {
        context.handleHostMessage({ source: host, data: { ...move, ...change } });
    }
    assert.deepEqual(moves, []);
    context.handleHostMessage({ source: host, data: move });
    context.currentState = 1;
    context.handleHostMessage({ source: host, data: { ...move, clockState: 1, direction: 1 } });
    assert.deepEqual(moves, [['A', -1], ['A', 1]]);
    context.currentState = 0;
    context.handleHostMessage({ source: host, data: { ...move, clockState: 0 } });
    assert.equal(moves.length, 2);

    const reset = { source: 'rosco-anfitrion', type: 'reset', gameId: 0 };
    context.handleHostMessage({ source: {}, data: reset });
    context.handleHostMessage({ source: host, data: { ...reset, gameId: 1 } });
    assert.deepEqual(resets, []);
    context.handleHostMessage({ source: host, data: reset });
    context.handleHostMessage({ source: host, data: reset });
    assert.deepEqual(resets, ['reset']);
    playing = false;
    context.handleHostMessage({ source: host, data: { ...reset, gameId: 1 } });
    assert.deepEqual(resets, ['reset']);
});

test('El anfitrión confirma antes de solicitar el reinicio', () => {
    let handler;
    let confirmed = false;
    const messages = [];
    const context = vm.createContext({
        resetButton: { addEventListener: (_, callback) => { handler = callback; } },
        confirm: (message) => { assert.match(message, /reiniciar/i); return confirmed; },
        liveState: { gameId: 7 },
        sendToBoard: (message) => messages.push(message)
    });
    vm.runInContext(hostScript.slice(hostScript.indexOf("resetButton.addEventListener('click'"), hostScript.indexOf('function validate(')), context);
    handler();
    assert.equal(messages.length, 0);
    confirmed = true;
    handler();
    assert.equal(messages.length, 1);
    assert.equal(messages[0].type, 'reset');
    assert.equal(messages[0].gameId, 7);
});

test('El panel privado muestra la pregunta y deshabilita respuestas en pausa o sin datos', () => {
    const elements = Object.fromEntries(['live-title', 'live-question', 'live-answer']
        .map((id) => [id, { textContent: '' }]));
    const buttons = [{}, {}, {}];
    const positionButtons = [{}, {}];
    const context = vm.createContext({
        document: { getElementById: (id) => elements[id] },
        answerControls: buttons,
        positionControls: positionButtons,
        resetButton: {},
        envelopes: [data.sobres[0]],
        liveState: { playing: true, player: 'A', team: 'Azul', envelope: 1, index: 0, letter: 'A', active: true }
    });
    vm.runInContext(hostScript.slice(hostScript.indexOf('function renderLive('), hostScript.indexOf("window.addEventListener('message'")), context);
    context.renderLive();
    assert.match(elements['live-title'].textContent, /Azul.*Sobre 1.*Letra A/);
    assert.equal(elements['live-question'].textContent, `Empieza con la A: ${data.sobres[0].preguntas[0].pregunta}`);
    assert.equal(elements['live-answer'].textContent, data.sobres[0].preguntas[0].respuesta);
    assert.ok(buttons.every((button) => !button.disabled));
    assert.ok(positionButtons.every((button) => !button.disabled));
    assert.equal(context.resetButton.disabled, false);
    const containedIndex = data.sobres[1].preguntas.findIndex((question) => question.tipo === 'contiene');
    const contained = data.sobres[1].preguntas[containedIndex];
    context.envelopes = [data.sobres[1]];
    context.liveState.envelope = 2;
    context.liveState.index = containedIndex;
    context.liveState.letter = contained.letra;
    context.renderLive();
    assert.equal(elements['live-question'].textContent, `Contiene la ${contained.letra}: ${contained.pregunta}`);
    context.liveState.active = false;
    context.renderLive();
    assert.ok(buttons.every((button) => button.disabled));
    assert.ok(positionButtons.every((button) => !button.disabled));
    context.liveState.active = true;
    context.envelopes = [];
    context.renderLive();
    assert.ok(buttons.every((button) => button.disabled));
    assert.equal(elements['live-answer'].textContent, '');
    assert.match(elements['live-question'].textContent, /Cargá rosco_sobres\.json/);
    context.liveState.index = -1;
    context.renderLive();
    assert.ok(positionButtons.every((button) => button.disabled));
    context.liveState.index = 0;
    context.liveState.player = null;
    context.renderLive();
    assert.ok(positionButtons.every((button) => button.disabled));
    context.liveState.playing = false;
    context.renderLive();
    assert.equal(context.resetButton.disabled, true);
});

test('El reloj descuenta el tiempo transcurrido y se detiene al llegar a cero', () => {
    const script = read('rosco_doble_con_relojes.html').match(/<script>([\s\S]*?)<\/script>/)[1];
    let now = 1500;
    const calls = [];
    const context = vm.createContext({
        performance: { now: () => now },
        countdownBeep: (_, previous) => previous,
        triggerVibration: () => calls.push('vibrate'),
        updateUI: () => calls.push('update'),
        clearInterval: () => {}
    });
    vm.runInContext(`
        let lastTickTime = 1000, remainingMsA = 1000, remainingMsB = 1000;
        let currentState = 1, timerId = 1, lastBeepSecondA = null, lastBeepSecondB = null;
        ${script.slice(script.indexOf('function stopTimerLoop('), script.indexOf('function startTimerLoop('))}
    `, context);
    context.tickTimer();
    assert.equal(vm.runInContext('remainingMsA', context), 500);
    now = 2200;
    context.tickTimer();
    assert.equal(vm.runInContext('remainingMsA', context), 0);
    assert.equal(vm.runInContext('currentState', context), 2);
    context.tickTimer();
    assert.deepEqual(calls, ['update', 'vibrate', 'update']);
});
