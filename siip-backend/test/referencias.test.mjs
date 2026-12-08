import assert from 'node:assert/strict';
import { test } from 'node:test';
import session from '@fastify/session';
import { hash } from 'argon2';
import { buildApp } from '../src/app.ts';
import { envSchema } from '../src/env.ts';
import { crearReferenciaSchema, agregarValorSchema } from '../src/modules/administracion/schemas/referencias.schema.ts';
import { createReferenciasRepository } from '../src/modules/administracion/repositories/referencias.repository.ts';

const origin = 'http://localhost:5173', password = 'Synthetic-password-2026!';
const password_hash = await hash(password);
const url = '/api/v1/administracion/variables-fijas';
const input = { clave: 'POBLACION', nombre: 'Población municipal', unidadMedida: 'personas', valor: '123456.01234567890123456789', fuente: 'Fuente sintética 2026', vigenteDesde: '2027-01-01' };
const valor = { id: '9007199254740994', version: 1, valor: input.valor, fuente: input.fuente, vigenteDesde: input.vigenteDesde, autorizadoPor: '1', autorizadoEn: '2026-12-08T12:00:00.000Z' };
const resultado = { id: '9007199254740993', clave: input.clave, nombre: input.nombre, unidadMedida: input.unidadMedida, ultimaVersion: valor, valores: [valor] };
const cookie = r => (Array.isArray(r.headers['set-cookie']) ? r.headers['set-cookie'][0] : r.headers['set-cookie']).split(';')[0];
async function fixture(t, disponible = true) {
  const account = { id: '1', nombre: 'Admin', correo: 'admin@example.test', password_hash, rol: 'administrador', activo: true, dependencia_id: null, dependencia_activa: null };
  const calls = [];
  const app = await buildApp(envSchema.parse({ FRONTEND_ORIGIN: origin, SESSION_SECRET: 'synthetic-secret-with-more-than-32-characters' }), {
    repository: { async findByCorreo() { return account; }, async findById() { return account; } }, sessionStore: new session.MemoryStore(),
    referencias: disponible ? {
      async list() { calls.push(['list']); return [resultado]; }, async find(id) { calls.push(['find', id]); return resultado; },
      async create(data, actor) { calls.push(['create', data, actor]); return resultado; },
      async addValue(id, data, actor) { calls.push(['add', id, data, actor]); return resultado; },
    } : undefined,
  });
  app.log.level = 'silent'; t.after(() => app.close());
  const initial = await app.inject('/api/v1/auth/sesion');
  const login = await app.inject({ method: 'POST', url: '/api/v1/auth/sesion', payload: { correo: account.correo, password }, headers: { origin, cookie: cookie(initial), 'x-csrf-token': initial.json().csrf_token } });
  assert.equal(login.statusCode, 200);
  return { app, account, calls, headers: { origin, cookie: cookie(login), 'x-csrf-token': login.json().csrf_token } };
}
test('variables fijas: solo Administrador puede leer y autorizar; escrituras exigen Origin/CSRF', async t => {
  const { app, account, calls, headers } = await fixture(t);
  assert.equal((await app.inject(url)).statusCode, 401);
  const operations = [ ['GET', url], ['GET', url + '/1'], ['POST', url, input], ['POST', url + '/1/valores', { version: 1, valor: '5', fuente: 'Fuente', vigenteDesde: '2028-01-01' }] ];
  for (const rol of ['captura', 'revision', 'consulta']) {
    Object.assign(account, { rol, dependencia_id: rol === 'consulta' ? null : '7', dependencia_activa: rol !== 'consulta' });
    for (const [method, path, payload] of operations) assert.equal((await app.inject({ method, url: path, payload, headers })).statusCode, 403);
  }
  account.rol = 'administrador';
  for (const invalid of [{ ...headers, origin: 'https://other.example.test' }, { ...headers, 'x-csrf-token': 'invalid' }]) {
    for (const [method, path, payload] of operations.filter(o => o[0] === 'POST')) assert.equal((await app.inject({ method, url: path, payload, headers: invalid })).statusCode, 403);
  }
  assert.equal(calls.length, 0);
  const saved = await app.inject({ method: 'POST', url, headers, payload: { ...input, clave: ' poblacion ' } });
  assert.equal(saved.statusCode, 201, saved.body);
  assert.equal(saved.json().id, resultado.id); assert.equal(saved.json().ultimaVersion.valor, input.valor);
  assert.equal(calls[0][1].clave, 'POBLACION'); assert.equal(calls[0][2], '1');
  assert.equal((await app.inject({ url, headers })).headers['cache-control'], 'no-store');
  assert.equal((await app.inject({ url: url + '/' + resultado.id, headers })).statusCode, 200);
  assert.equal((await app.inject({ method: 'POST', url: url + '/' + resultado.id + '/valores', headers, payload: operations[3][2] })).statusCode, 201);
  assert.equal(calls.at(-1)[1], resultado.id); assert.equal(calls.at(-1)[3], '1');
});
test('variables fijas: validación estricta de fechas, decimales, clave y autor', async t => {
  for (const data of [ { ...input, vigenteDesde: '2027-02-29' }, { ...input, vigenteDesde: '0000-01-01' }, { ...input, valor: '1e3' }, { ...input, valor: 'NaN' }, { ...input, valor: 5 }, { ...input, valor: '9'.repeat(33) }, { ...input, clave: "X'; DROP TABLE usuarios;--" }, { ...input, autorizadoPor: '9' }, { ...input, fuente: ' ' } ]) assert.equal(crearReferenciaSchema.safeParse(data).success, false);
  assert.equal(agregarValorSchema.safeParse({ version: 0, valor: '1', fuente: 'Fuente', vigenteDesde: '2027-01-01' }).success, false);
  const { app, headers } = await fixture(t, false);
  assert.equal((await app.inject({ url, headers })).statusCode, 503);
});
test('variables fijas: consultas parametrizan IDs y un fallo de auditoría revierte la autorización', async () => {
  const calls = []; let auditFailure = true;
  const rows = [{ ...valor, autorizadoEn: new Date(valor.autorizadoEn) }];
  const client = { async query(sql, params) {
    calls.push({ sql, params });
    if (sql.includes('INSERT INTO referencias_fijas') || sql.includes('FOR UPDATE')) return { rows: [{ id: resultado.id }] };
    if (sql.includes('FROM referencias_fijas WHERE')) return { rows: [resultado] };
    if (sql.includes('FROM valores_referencia_fija')) return { rows };
    if (sql.includes('INSERT INTO auditoria') && auditFailure) throw new Error('Auditoría no disponible');
    return { rows: [] };
  }, release() {} };
  const repo = createReferenciasRepository({ query: client.query, connect: async () => client });
  const attack = "'; DROP TABLE usuarios;--";
  await repo.find(attack);
  assert.ok(calls.some(c => c.params?.includes(attack))); assert.ok(calls.every(c => !c.sql.includes(attack)));
  await assert.rejects(repo.create({ ...input, fuente: attack }, '1'), /Auditoría no disponible/);
  assert.equal(calls.at(-1).sql, 'ROLLBACK'); assert.ok(calls.every(c => !c.sql.includes(attack)));
  auditFailure = false;
  await assert.rejects(repo.addValue(resultado.id, { version: 2, valor: '1', fuente: 'Fuente', vigenteDesde: '2028-01-01' }, '1'), { codigo: 'REFERENCIA_DESACTUALIZADA' });
  await assert.rejects(repo.addValue(resultado.id, { version: 1, valor: '1', fuente: 'Fuente', vigenteDesde: '2027-01-01' }, '1'), { codigo: 'VIGENCIA_NO_POSTERIOR' });
});
