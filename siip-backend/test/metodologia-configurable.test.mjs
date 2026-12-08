import assert from 'node:assert/strict';
import { test } from 'node:test';
import { guardarMetodologiaSchema } from '../src/modules/indicadores/schemas/metodologia.schema.ts';
import { simularMetodologiaConfigurable, pendientesMetodologia } from '../src/modules/indicadores/services/metodologia-configurable.service.ts';

const p = id => ({ origen: 'periodica', variableId: id });
const bandas = { tipo: 'bandas', sentido: 'ascendente', amarillo: '75', verde: '90', incluyeAmarillo: false, incluyeVerde: true };
const regla = (calculo, semaforo = bandas) => ({ tipo: 'configurable', calculo, semaforo });
const porcentaje = { tipo: 'porcentaje_parte_total', numerador: p('1'), denominador: p('2') };
const simular = (calculo, valores, semaforo = bandas, historial = []) => simularMetodologiaConfigurable({ versionVariables: 1, regla: regla(calculo, semaforo), valores, historial });

test('las siete operaciones usan parámetros propios y conservan decimales, ceros y causas', () => {
  for (const [calculo, valores, valor] of [
    [porcentaje, { numerador: '75', denominador: '100' }, '75'],
    [{ tipo: 'cociente', numerador: p('1'), denominador: p('2'), factor: '1000' }, { numerador: '3', denominador: '8' }, '375'],
    [{ tipo: 'variacion', actual: p('1'), anterior: { origen: 'historica', variableId: '1', periodo: 'mismo_periodo_anio_anterior' }, factor: '100' }, { actual: '80', anterior: '100' }, '-20'],
    [{ tipo: 'complemento', base: p('1'), parte: p('2'), factor: '100' }, { base: '100', parte: '30' }, '70'],
    [{ tipo: 'crecimiento_real', actual: p('1'), anterior: p('2'), inflacion: { origen: 'referencia', clave: 'inflacion_anual' } }, { actual: '121', anterior: '100', inflacion: '10' }, '10'],
    [{ tipo: 'directo', variable: p('1') }, { variable: '3.5' }, '3.5'],
    [{ tipo: 'suma', sumandos: [p('1'), p('2')] }, { sumando1: '0.1', sumando2: '0.2' }, '0.3'],
  ]) assert.equal(simular(calculo, valores).valor, valor);
  assert.deepEqual(simular(porcentaje, { numerador: '0', denominador: '0' }), { valor: null, semaforo: null, motivo: 'DENOMINADOR_CERO' });
  for (const [n, d] of [['1', '0'], ['2', '1'], ['1.5', '2'], ['-1', '2']]) assert.throws(() => simular(porcentaje, { numerador: n, denominador: d }));
  assert.throws(() => simular(porcentaje, { numerador: '1', denominador: '2', otro: '3' }), { codigo: 'OPERANDOS_INCOMPLETOS' });
});

test('bandas ascendentes/descendentes respetan cada operador antes del redondeo', () => {
  const directo = { tipo: 'directo', variable: p('1') };
  for (const [valor, color] of [['74.999', 'rojo'], ['75', 'rojo'], ['75.0001', 'amarillo'], ['89.9999', 'amarillo'], ['90', 'verde']])
    assert.equal(simular(directo, { variable: valor }).semaforo, color);
  assert.equal(simular(directo, { variable: '75' }, { ...bandas, incluyeAmarillo: true }).semaforo, 'amarillo');
  const descendente = { ...bandas, sentido: 'descendente', verde: '-3', amarillo: '3', incluyeVerde: true, incluyeAmarillo: false };
  for (const [valor, color] of [['-3', 'verde'], ['0', 'amarillo'], ['3', 'rojo']]) assert.equal(simular(directo, { variable: valor }, descendente).semaforo, color);
  const { sentido, ...limites } = bandas;
  const meta = { ...limites, tipo: 'porcentaje_meta', meta: '10', amarillo: '70', incluyeAmarillo: true };
  assert.equal(simular(directo, { variable: '7' }, meta).semaforo, 'amarillo');
  assert.equal(simular(directo, { variable: '9' }, meta).semaforo, 'verde');
});

test('tendencias conservan meta, dos incrementos, dos/tres no incrementos y secuencias mixtas pendientes', () => {
  const directo = { tipo: 'directo', variable: p('1') };
  const tendencia = { tipo: 'tendencia_meta', meta: '100', incrementosVerde: 2, noIncrementosAmarillo: 2, noIncrementosRojo: 3, secuenciasMixtas: 'pendiente' };
  for (const [actual, historial, color, motivo] of [
    ['100', [], 'verde', null], ['15', ['10', '12'], 'verde', null],
    ['9', ['10', '10'], 'amarillo', null], ['9', ['10', '10', '9'], 'rojo', null],
    ['11', ['10', '10'], null, 'REGLA_PENDIENTE'], ['12', ['10'], null, 'HISTORIAL_INSUFICIENTE'],
  ]) { const r = simular(directo, { variable: actual }, tendencia, historial); assert.equal(r.semaforo, color); assert.equal(r.motivo, motivo); }
  assert.equal(simular(directo, { variable: '10' }, { tipo: 'comparacion_anterior', incrementoMaximoAmarillo: '2', ceroEsVerde: true }, ['8']).semaforo, 'amarillo');
  assert.equal(simular(directo, { variable: '11' }, { tipo: 'comparacion_anterior', incrementoMaximoAmarillo: '2', ceroEsVerde: true }, ['8']).semaforo, 'rojo');
});

test('configuración estricta: sin expresiones, tipos desconocidos, campos sobrantes ni umbrales invertidos', () => {
  const input = { version: 0, versionVariables: 1, regla: regla(porcentaje) };
  assert.equal(guardarMetodologiaSchema.safeParse(input).success, true);
  for (const r of [regla({ ...porcentaje, tipo: 'eval' }), regla({ ...porcentaje, formula: 'N/D' }),
    regla(porcentaje, { ...bandas, amarillo: '95' }), regla(porcentaje, { ...bandas, amarillo: "1; DROP TABLE indicadores" }),
    regla(porcentaje, { ...bandas, tipo: 'porcentaje_meta', meta: '0' }), regla({ ...porcentaje, numerador: { origen: 'manual', valor: '10' } })])
    assert.equal(guardarMetodologiaSchema.safeParse({ ...input, regla: r }).success, false);
});

test('la preparación permite métodos integrados y conserva los bloqueos metodológicos pendientes', () => {
  const contexto = { unidadResultado: '%', sentido: 'Ascendente', acumulacion: 'No acumulable', variables: ['1', '2'].map(id => ({ id, tipoDato: 'entero', unidadMedida: 'reportes' })) };
  assert.deepEqual(pendientesMetodologia(regla(porcentaje), contexto), []);
  for (const tipoVariable of ['fija', 'calculado']) {
    const clasificado = { ...contexto, variables: contexto.variables.map(v => ({ ...v, tipoVariable })) };
    assert.match(pendientesMetodologia(regla(porcentaje), clasificado).join(' '), /captura periódica/);
    assert.match(pendientesMetodologia({ tipo: 'porcentaje_parte_total', numeradorId: '1', denominadorId: '2' }, clasificado).join(' '), /captura periódica/);
  }
  assert.match(pendientesMetodologia(regla(porcentaje),{...contexto,variables:contexto.variables.map(v=>({...v,tipoVariable:'consolidada'}))}).join(' '),/consolidación/);
  assert.deepEqual(pendientesMetodologia(regla(porcentaje), { ...contexto,
    variables: contexto.variables.map(v => ({ ...v, tipoVariable: 'actualizacion_periodica' })) }), []);
  assert.deepEqual(pendientesMetodologia(regla({ ...porcentaje, denominador: { origen: 'referencia', clave: 'universo' } }), contexto), []);
  assert(pendientesMetodologia(regla(porcentaje), { ...contexto, acumulacion: 'Acumulable' }).length);
  assert.deepEqual(pendientesMetodologia(regla({ tipo: 'directo', variable: p('1') }), contexto), []);
});
