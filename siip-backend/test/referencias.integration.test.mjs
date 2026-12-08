import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { config } from 'dotenv';
import session from '@fastify/session';
import { createPool } from '../src/database/pool.ts';
import { buildApp } from '../src/app.ts';
import { envSchema } from '../src/env.ts';
import { createAuthRepository } from '../src/modules/auth/repositories/auth.repository.ts';
import { createUsersRepository } from '../src/modules/administracion/repositories/usuarios.repository.ts';
import { createUsersService } from '../src/modules/administracion/services/usuarios.service.ts';
import { createReferenciasRepository } from '../src/modules/administracion/repositories/referencias.repository.ts';
config({ quiet: true });

test('PostgreSQL aislado: SQL 013, autorización, precisión, vigencia, concurrencia y rollback de referencias', {
  skip: !process.env.TEST_DATABASE_URL, timeout: 90000,
}, async () => {
  const schema = 'siip_test_' + randomUUID().replaceAll('-', '');
  assert.match(schema, /^siip_test_[a-f0-9]{32}$/);
  const database = createPool(process.env.TEST_DATABASE_URL);
  let pool, app, created = false;
  try {
    await database.query(`CREATE SCHEMA "${schema}"`); created = true;
    const connection = new URL(process.env.TEST_DATABASE_URL);
    connection.searchParams.set('options', '-c search_path=' + schema);
    pool = createPool(connection.toString());
    assert.equal((await pool.query('SELECT current_schema() AS schema')).rows[0].schema, schema);
    for (const file of ['001_auth_propuesta.sql', '002_auditoria_configuracion.sql', '005_alta_indicadores.sql', '006_variables_dependencias.sql', '007_metodologias_indicador.sql', '013_variables_fijas.sql']) {
      await pool.query(await readFile(new URL('../sql/' + file, import.meta.url), 'utf8'));
    }
    // La migración repetida no elimina el catálogo ni las restricciones existentes.
    await pool.query(await readFile(new URL('../sql/013_variables_fijas.sql', import.meta.url), 'utf8'));
    const password = 'Synthetic-reference-password-2026!', origin = 'http://localhost:5173';
    const service = createUsersService(createUsersRepository(pool));
    const admin = await service.createInitialAdmin({ nombre: 'Admin sintético', correo: 'admin@example.test', password });
    const repo = createReferenciasRepository(pool);
    app = await buildApp(envSchema.parse({ FRONTEND_ORIGIN: origin, SESSION_SECRET: randomUUID() }), {
      repository: createAuthRepository(pool), sessionStore: new session.MemoryStore(), referencias: repo,
    });
    app.log.level = 'silent';
    const cookie = r => (Array.isArray(r.headers['set-cookie']) ? r.headers['set-cookie'][0] : r.headers['set-cookie']).split(';')[0];
    const initial = await app.inject('/api/v1/auth/sesion');
    const login = await app.inject({ method: 'POST', url: '/api/v1/auth/sesion', payload: { correo: admin.correo, password }, headers: { origin, cookie: cookie(initial), 'x-csrf-token': initial.json().csrf_token } });
    assert.equal(login.statusCode, 200, login.body);
    const headers = { origin, cookie: cookie(login), 'x-csrf-token': login.json().csrf_token };
    const url = '/api/v1/administracion/variables-fijas';
    const input = { clave: 'POBLACION_QA', nombre: 'Referencia sintética', unidadMedida: 'personas', valor: '12345678901234567890.123456789012', fuente: "Fuente QA '; DROP TABLE usuarios; --", vigenteDesde: '2027-01-01' };
    const response = await app.inject({ method: 'POST', url, headers, payload: input });
    assert.equal(response.statusCode, 201, response.body);
    const first = response.json();
    assert.equal(first.ultimaVersion.valor, input.valor);
    assert.equal(first.ultimaVersion.autorizadoPor, admin.id);
    assert.equal((await repo.list())[0].ultimaVersion.valor, input.valor);
    assert.equal((await app.inject({ url: url + '/' + first.id, headers })).json().valores.length, 1);
    assert.equal((await app.inject({ method: 'POST', url, headers, payload: input })).statusCode, 409);
    const next = { version: 1, valor: '9.25', fuente: 'Fuente QA siguiente', vigenteDesde: '2028-01-01' };
    const concurrent = await Promise.all([1, 2].map(() => app.inject({ method: 'POST', url: url + '/' + first.id + '/valores', headers, payload: next })));
    assert.deepEqual(concurrent.map(r => r.statusCode).sort(), [201, 409]);
    const history = await repo.find(first.id);
    assert.equal(history.valores.length, 2); assert.equal(history.ultimaVersion.version, 2);
    assert.equal(history.valores[1].valor, input.valor); assert.equal(history.valores[1].fuente, input.fuente);
    await assert.rejects(repo.addValue(first.id, { ...next, version: 2 }, admin.id), { codigo: 'VIGENCIA_NO_POSTERIOR' });
    const audit = (await pool.query("SELECT antes, despues FROM auditoria_configuracion WHERE entidad='referencias_fijas' ORDER BY id")).rows;
    assert.equal(audit.length, 2); assert.equal(audit[0].antes, null);
    assert.equal(audit[1].antes.ultimaVersion.version, 1); assert.equal(audit[1].despues.ultimaVersion.version, 2);
    // Fallo de auditoría tras la inserción: no debe quedar ni valor ni versión extra.
    await pool.query("ALTER TABLE auditoria_configuracion ADD CONSTRAINT qa_audit_failure CHECK (entidad <> 'referencias_fijas') NOT VALID");
    await assert.rejects(repo.addValue(first.id, { ...next, version: 2, vigenteDesde: '2029-01-01' }, admin.id));
    await assert.rejects(repo.create({ ...input, clave: 'ROLLBACK_QA' }, admin.id));
    assert.equal((await repo.find(first.id)).valores.length, 2); assert.equal((await repo.list()).length, 1);
    assert.equal((await pool.query('SELECT count(*)::int AS n FROM usuarios')).rows[0].n, 1);
    assert.equal((await pool.query('SELECT count(*)::int AS n FROM indicadores')).rows[0].n, 0);
  } finally {
    await app?.close(); await pool?.end();
    if (created) await database.query(`DROP SCHEMA "${schema}" CASCADE`);
    await database.end();
  }
});
