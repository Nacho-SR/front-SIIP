import type { Pool, PoolClient } from 'pg';
import { HttpError } from '../../../shared/http-error.js';
import { crearReferenciaSchema, agregarValorSchema } from '../schemas/referencias.schema.js';
import type { CrearReferencia, AgregarValor, ValorReferencia, Referencia, HistorialReferencia } from '../schemas/referencias.schema.js';

export interface ReferenciasRepository {
  list(): Promise<Referencia[]>;
  find(id: string): Promise<HistorialReferencia>;
  create(input: CrearReferencia, actorId: string): Promise<HistorialReferencia>;
  addValue(id: string, input: AgregarValor, actorId: string): Promise<HistorialReferencia>;
}
type Database = Pool | PoolClient;
const columnasValor = `v.id::text, v.version, v.valor::text, v.fuente, to_char(v.vigente_desde, 'YYYY-MM-DD') AS "vigenteDesde",
  v.autorizado_por::text AS "autorizadoPor", v.autorizado_en AS "autorizadoEn"`;
async function detalle(db: Database, id: string): Promise<HistorialReferencia> {
  const referencia = (await db.query<Omit<Referencia, 'ultimaVersion'>>(`SELECT id::text, clave, nombre, unidad_medida AS "unidadMedida"
    FROM referencias_fijas WHERE id = $1`, [id])).rows[0];
  if (!referencia) throw new HttpError(404, 'REFERENCIA_NO_ENCONTRADA', 'No se encontró la variable fija.');
  const valores = (await db.query<Omit<ValorReferencia, 'autorizadoEn'> & { autorizadoEn: Date }>(`SELECT ${columnasValor}
    FROM valores_referencia_fija v WHERE referencia_id = $1 ORDER BY version DESC LIMIT 100`, [id])).rows
    .map(v => ({ ...v, autorizadoEn: v.autorizadoEn.toISOString() }));
  if (!valores[0]) throw new HttpError(409, 'REFERENCIA_SIN_VALOR', 'La variable fija no tiene un valor autorizado.');
  return { ...referencia, ultimaVersion: valores[0], valores };
}
function databaseError(error: unknown): never {
  const code = (error as { code?: string }).code;
  if (code === '42P01' || code === '42703') throw new HttpError(503, 'REFERENCIAS_NO_CONFIGURADAS', 'Falta aplicar SQL 013 para configurar variables fijas.');
  if (code === '23505') throw new HttpError(409, 'REFERENCIA_DUPLICADA', 'La clave o fecha de vigencia ya está registrada. Recarga la configuración.');
  throw error;
}
export function createReferenciasRepository(pool: Pool): ReferenciasRepository {
  async function guardar(id: string | null, data: CrearReferencia | AgregarValor, actorId: string) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      let anterior: HistorialReferencia | null = null;
      if (id) {
        const row = (await client.query('SELECT id FROM referencias_fijas WHERE id = $1 FOR UPDATE', [id])).rows[0];
        if (!row) throw new HttpError(404, 'REFERENCIA_NO_ENCONTRADA', 'No se encontró la variable fija.');
        anterior = await detalle(client, id);
        if (!('version' in data) || data.version !== anterior.ultimaVersion.version) {
          throw new HttpError(409, 'REFERENCIA_DESACTUALIZADA', 'Otra persona agregó un valor. Recarga el historial antes de guardar.');
        }
        if (data.vigenteDesde <= anterior.ultimaVersion.vigenteDesde) {
          throw new HttpError(422, 'VIGENCIA_NO_POSTERIOR', 'La nueva vigencia debe ser posterior a la última registrada. Los valores anteriores se conservan.');
        }
      } else {
        const nuevo = crearReferenciaSchema.parse(data);
        id = (await client.query<{ id: string }>(`INSERT INTO referencias_fijas (clave, nombre, unidad_medida)
          VALUES ($1, $2, $3) RETURNING id::text`, [nuevo.clave, nuevo.nombre, nuevo.unidadMedida])).rows[0]!.id;
      }
      await client.query(`INSERT INTO valores_referencia_fija (referencia_id, version, valor, fuente, vigente_desde, autorizado_por)
        VALUES ($1, $2, $3::numeric, $4, $5::date, $6)`,
      [id, (anterior?.ultimaVersion.version ?? 0) + 1, data.valor, data.fuente, data.vigenteDesde, actorId]);
      const resultado = await detalle(client, id);
      await client.query(`INSERT INTO auditoria_configuracion (actor_id, entidad, registro_id, accion, antes, despues)
        VALUES ($1, 'referencias_fijas', $2, $3, $4::jsonb, $5::jsonb)`,
      [actorId, id, anterior ? 'modificar' : 'crear', anterior ? JSON.stringify({ ...anterior, valores: undefined }) : null,
        JSON.stringify({ ...resultado, valores: undefined })]);
      await client.query('COMMIT');
      return resultado;
    } catch (error) {
      await client.query('ROLLBACK');
      return databaseError(error);
    } finally { client.release(); }
  }
  return {
    async list() {
      try {
        const rows = (await pool.query<Omit<Referencia, 'ultimaVersion'> & { ultimaVersion: ValorReferencia }>(`
          SELECT r.id::text, r.clave, r.nombre, r.unidad_medida AS "unidadMedida", to_jsonb(ultimo) AS "ultimaVersion"
          FROM referencias_fijas r JOIN LATERAL (SELECT ${columnasValor}
            FROM valores_referencia_fija v WHERE referencia_id = r.id ORDER BY version DESC LIMIT 1) ultimo ON true
          ORDER BY r.clave`)).rows;
        return rows;
      } catch (error) { return databaseError(error); }
    },
    async find(id) { try { return await detalle(pool, id); } catch (error) { return databaseError(error); } },
    create(input, actorId) { return guardar(null, crearReferenciaSchema.parse(input), actorId); },
    addValue(id, input, actorId) { return guardar(id, agregarValorSchema.parse(input), actorId); },
  };
}
