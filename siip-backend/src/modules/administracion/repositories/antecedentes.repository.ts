import {fechaOperacion,relojIndicador} from '../../../shared/indicadores-prueba.js';
import type {Pool, PoolClient} from 'pg';
import {Decimal} from 'decimal.js';
import {HttpError} from '../../../shared/http-error.js';
import {leerMetodologias} from '../../indicadores/repositories/metodologia.repository.js';
import {inicioPeriodoValido, periodoNatural} from '../../indicadores/services/periodos.service.js';
import {guardarAntecedenteSchema, type GuardarAntecedente, type Antecedente} from '../schemas/antecedentes.schema.js';

export interface AntecedentesRepository {
  list(indicadorId: string): Promise<Antecedente[]>;
  save(indicadorId: string, data: GuardarAntecedente, actorId: string): Promise<Antecedente>;
}
type DB = Pool | PoolClient;
const columnas = `id::text, indicador_id::text AS "indicadorId", metodologia_id::text AS "metodologiaId", variable_id::text AS "variableId",
  to_char(periodo_inicio,'YYYY-MM-DD') AS "periodoInicio", version, valor::text, unidad_medida AS "unidadMedida", fuente,
  autorizado_por::text AS "autorizadoPor", autorizado_en AS "autorizadoEn"`;
async function listar(db: DB, id: string) {
  return (await db.query<Omit<Antecedente,'autorizadoEn'> & {autorizadoEn: Date}>(`SELECT ${columnas}
    FROM antecedentes_iniciales WHERE indicador_id=$1 ORDER BY periodo_inicio DESC, id DESC`, [id])).rows
    .map(r => ({...r, autorizadoEn:r.autorizadoEn.toISOString()}));
}
function databaseError(e: unknown): never {
  const code=(e as {code?:string}).code;
  if (['42P01','42703'].includes(code ?? '')) throw new HttpError(503,'ANTECEDENTES_NO_CONFIGURADOS','Falta aplicar SQL 015 para registrar antecedentes iniciales.');
  if (code==='23505') throw new HttpError(409,'ANTECEDENTE_DESACTUALIZADO','Otra persona registró un antecedente. Recarga antes de continuar.');
  throw e;
}
export function createAntecedentesRepository(pool: Pool): AntecedentesRepository {
  return {
    async list(id) {try {return await listar(pool,id);} catch(e){return databaseError(e);}},
    async save(id,input,actorId) {
      const data=guardarAntecedenteSchema.parse(input), db=await pool.connect();
      try {
        await db.query('BEGIN');
        if (!(await db.query('SELECT id FROM indicadores WHERE id=$1 FOR UPDATE',[id])).rows.length) throw new HttpError(404,'INDICADOR_NO_ENCONTRADO','No se encontró el indicador.');
        const m=(await leerMetodologias(db,id)).metodologias.find(m=>m.id===data.metodologiaId);
        if (!m) throw new HttpError(422,'METODOLOGIA_AJENA','Selecciona una metodología guardada del indicador.');
        if (!inicioPeriodoValido(data.periodoInicio,m.contexto.frecuencia)) throw new HttpError(422,'PERIODO_INVALIDO','Selecciona un inicio natural de la frecuencia del indicador.');
        const real=(await db.query<{hoy:string}>("SELECT to_char(now() AT TIME ZONE 'America/Mexico_City','YYYY-MM-DD') AS hoy")).rows[0]!.hoy;
        const hoy=fechaOperacion(await relojIndicador(db,id),real);
        if (periodoNatural(data.periodoInicio,m.contexto.frecuencia).fin >= hoy) throw new HttpError(422,'ANTECEDENTE_NO_HISTORICO','El antecedente debe corresponder a un periodo que ya terminó.');
        const first=(await db.query<{inicio:string|null}>("SELECT to_char(min(primer_periodo),'YYYY-MM-DD') AS inicio FROM activaciones_indicador WHERE indicador_id=$1",[id])).rows[0]?.inicio;
        if (first && data.periodoInicio >= first) throw new HttpError(422,'ANTECEDENTE_NO_INICIAL','Los antecedentes iniciales deben ser anteriores al primer periodo de activación. No sustituyen aportaciones del sistema.');
        const variable=data.variableId ? m.contexto.variables.find(v=>v.id===data.variableId) : undefined;
        if (data.variableId && !variable) throw new HttpError(422,'VARIABLE_AJENA','La variable no pertenece a la metodología seleccionada.');
        const unidad=variable?.unidadMedida ?? m.contexto.unidadResultado;
        if (unidad.trim().toLowerCase()!==data.unidadMedida.toLowerCase()) throw new HttpError(422,'UNIDAD_INCOMPATIBLE','La unidad debe coincidir con la variable o resultado de la metodología.');
        if (variable?.tipoDato==='entero' && !new Decimal(data.valor).isInteger()) throw new HttpError(422,'TIPO_INVALIDO','La variable requiere un antecedente entero.');
        const previous=(await db.query<Omit<Antecedente,'autorizadoEn'>&{autorizadoEn:Date}>(`SELECT ${columnas} FROM antecedentes_iniciales
          WHERE metodologia_id=$1 AND variable_id IS NOT DISTINCT FROM $2::bigint AND periodo_inicio=$3::date ORDER BY version DESC LIMIT 1`,[m.id,data.variableId,data.periodoInicio])).rows[0];
        if ((previous?.version ?? 0)!==data.version) throw new HttpError(409,'ANTECEDENTE_DESACTUALIZADO','Cambió el antecedente. Recarga su versión antes de guardar.');
        const row=(await db.query<Omit<Antecedente,'autorizadoEn'>&{autorizadoEn:Date}>(`INSERT INTO antecedentes_iniciales
          (indicador_id,metodologia_id,variable_id,periodo_inicio,version,valor,unidad_medida,fuente,autorizado_por)
          VALUES($1,$2,$3,$4::date,$5,$6::numeric,$7,$8,$9) RETURNING ${columnas}`,
          [id,m.id,data.variableId,data.periodoInicio,data.version+1,data.valor,unidad,data.fuente,actorId])).rows[0]!;
        const result={...row,autorizadoEn:row.autorizadoEn.toISOString()};
        await db.query(`INSERT INTO auditoria_configuracion(actor_id,entidad,registro_id,accion,antes,despues)
          VALUES($1,'antecedentes_iniciales',$2,$3,$4::jsonb,$5::jsonb)`,[actorId,result.id,previous?'modificar':'crear',previous?JSON.stringify(previous):null,JSON.stringify(result)]);
        await db.query('COMMIT');return result;
      } catch(e){await db.query('ROLLBACK');return databaseError(e);} finally{db.release();}
    },
  };
}
