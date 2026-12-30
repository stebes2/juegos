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

test('Los diez sobres tienen 25 preguntas válidas en el orden del rosco', () => {
    const result = validationContext.validate(data);
    assert.equal(result.length, 10);
    assert.equal(result.reduce((total, envelope) => total + envelope.preguntas.length, 0), 250);
});

test('El anfitrión rechaza sobres duplicados, preguntas incompletas y respuestas incompatibles', () => {
    for (const mutate of [
        (copy) => { copy.sobres[1].numero = 1; },
        (copy) => { copy.sobres[0].preguntas.pop(); },
        (copy) => { copy.sobres[0].preguntas[0].respuesta = 'Incorrecta'; },
        (copy) => { copy.sobres[0].preguntas[0].tipo = 'otro'; }
    ]) {
        const copy = structuredClone(data);
        mutate(copy);
        assert.throws(() => validationContext.validate(copy));
    }
});

test('El sorteo no repite sobres, requiere ambos equipos y permite volver a sortear al configurar', () => {
    const script = read('rosco_doble_con_relojes.html').match(/<script>([\s\S]*?)<\/script>/)[1];
    for (const random of [0, 0.999999]) {
        for (const first of ['A', 'B']) {
            const elements = Object.fromEntries(['draw-a', 'draw-b', 'start-button', 'draw-status']
                .map((id) => [id, { disabled: id === 'start-button', textContent: '' }]));
            const context = vm.createContext({
                document: { getElementById: (id) => elements[id] },
                Math: { random: () => random, floor: Math.floor }
            });
            vm.runInContext(script.slice(script.indexOf('const envelopes'), script.indexOf('// Construye las 25 letras')), context);
            const second = first === 'A' ? 'B' : 'A';
            context.drawEnvelope(first);
            assert.equal(elements['start-button'].disabled, true);
            const chosen = vm.runInContext(`envelopes.${first}`, context);
            assert.equal(chosen, random === 0 ? 1 : 10);
            context.drawEnvelope(first);
            assert.equal(vm.runInContext(`envelopes.${first}`, context), chosen);
            context.drawEnvelope(second);
            const other = vm.runInContext(`envelopes.${second}`, context);
            assert.ok(other >= 1 && other <= 10);
            assert.notEqual(chosen, other);
            assert.equal(elements['start-button'].disabled, false);
            context.resetEnvelopeDraw();
            assert.equal(vm.runInContext('envelopes.A === null && envelopes.B === null', context), true);
            assert.equal(elements['draw-a'].disabled, false);
            assert.equal(elements['draw-b'].disabled, false);
            assert.equal(elements['start-button'].disabled, true);
        }
    }
});
