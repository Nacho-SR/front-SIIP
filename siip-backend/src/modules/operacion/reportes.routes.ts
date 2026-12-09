import type { FastifyInstance, FastifyError } from 'fastify';
import {columnasPruebaSQL,calendarioPrueba,fechaOperacion,fechaPruebaSQL,relojIndicador,type RelojPrueba} from '../../shared/indicadores-prueba.js';
import type { Pool, PoolClient } from 'pg';
import type { z } from 'zod';
import { Decimal } from 'decimal.js';
import { isDeepStrictEqual } from 'node:util';
import { HttpError } from '../../shared/http-error.js';
import { requireRoles } from '../auth/guards/auth.guard.js';
import { leerMetodologias } from '../indicadores/repositories/metodologia.repository.js';
import { contextoMetodologiaSchema, type Metodologia } from '../indicadores/schemas/metodologia.schema.js';
import { inicioPeriodoValido, type Frecuencia } from '../indicadores/services/periodos.service.js';
import { calcularConjunto, plazoReporte } from './services/reportes-calculo.service.js';
import { enviarReporteSchema, revisionReporteSchema, reporteParamsSchema, paginaReportesSchema, reportesPropiosSchema, resultadosQuerySchema, bandejaRevisionSchema } from './schemas/reportes.schema.js';
import { idsPeriodicos } from '../indicadores/services/metodologia-configurable.service.js';
import { comprobarFuentes, resolverFuentes, fuentesLectura } from './repositories/fuentes.repository.js';
import { fuentesEvaluacionSchema, type FuentesEvaluacion } from './schemas/fuentes.schema.js';
import {responsableVariable} from '../indicadores/services/variables.service.js';
import {leerConciliaciones,conciliacionesVigentes} from './repositories/evidencias.repository.js';
import { cambiosAuditados } from './services/historial.service.js';
type DB = Pool | PoolClient;
type Reporte = RelojPrueba & {
    id: string;
    indicador_id: string;
    dependencia_id: string;
    periodo_inicio: string;
    metodologia_id: string | null;
    version: number;
    valores: Record<string, string>;
    observaciones: string;
    estado: 'enviado' | 'observado' | 'aprobado';
    creado_por: string;
    creado_en: Date;
    revisado_por: string | null;
    revisado_en: Date | null;
    motivo_revision: string | null;
    actualizado_en: Date;
    indicadorClave: string;
    indicadorNombre: string;
    dependenciaNombre: string;
    activo: boolean;
    frecuencia: Frecuencia;
    contexto: unknown;
    metodologiaVersion: number | null;
    fuentes_calculo?: unknown;
    evidencias?:Record<string,string>;
};
const columnas = `${columnasPruebaSQL},r.id::text, r.indicador_id::text, r.dependencia_id::text,
  to_char(r.periodo_inicio,'YYYY-MM-DD') AS periodo_inicio, r.metodologia_id::text, r.version,
  r.valores, r.observaciones, r.estado, r.creado_por::text, r.creado_en,
  r.revisado_por::text, r.revisado_en, r.motivo_revision, r.actualizado_en,
  i.codigo AS "indicadorClave", i.nombre AS "indicadorNombre", i.activo,
  i.periodicidad AS frecuencia, d.nombre AS "dependenciaNombre", m.contexto,
  m.version AS "metodologiaVersion", to_jsonb(r)->'fuentes_calculo' AS fuentes_calculo,to_jsonb(r)->'evidencias' AS evidencias`;
const tablas = `FROM reportes_operativos r JOIN indicadores i ON i.id=r.indicador_id
  JOIN dependencias d ON d.id=r.dependencia_id LEFT JOIN metodologias_indicador m ON m.id=r.metodologia_id`;
const duracion = (f: string) => `CASE ${f} WHEN 'Trimestral' THEN 3 WHEN 'Semestral' THEN 6 WHEN 'Anual' THEN 12 ELSE 1 END`;
async function fechaServidor(db: DB) {
    return (await db.query<{
        hoy: string;
    }>(`SELECT to_char(now() AT TIME ZONE 'America/Mexico_City','YYYY-MM-DD') AS hoy`)).rows[0]!.hoy;
}
async function bloquearIndicador(db: PoolClient, id: string) {
    const row = (await db.query<RelojPrueba & {
        activo: boolean; codigo: string;
        periodicidad: Frecuencia;
    }>(`SELECT activo, periodicidad, codigo,${columnasPruebaSQL} FROM indicadores i WHERE id=$1 FOR UPDATE`, [id])).rows[0];
    if (!row)
        throw new HttpError(404, 'INDICADOR_NO_ENCONTRADO', 'El indicador no existe.');
    return row;
}
async function leerReporte(db: DB, id: string, lock = false) {
    const row = (await db.query<Reporte>(`SELECT ${columnas} ${tablas} WHERE r.id=$1${lock ? ' FOR UPDATE OF r' : ''}`, [id])).rows[0];
    if (!row)
        throw new HttpError(404, 'REPORTE_NO_ENCONTRADO', 'No se encontró el reporte.');
    return row;
}
async function leerConjunto(db: DB, indicadorId: string, periodo: string) {
    return (await db.query<Reporte>(`SELECT ${columnas} ${tablas}
    WHERE r.indicador_id=$1 AND r.periodo_inicio=$2::date ORDER BY r.id`, [indicadorId, periodo])).rows;
}
async function metodologia(db: DB, indicadorId: string, id: string | null): Promise<Metodologia> {
    const saved = id && (await leerMetodologias(db, indicadorId)).metodologias.find(m => m.id === id);
    if (!saved)
        throw new HttpError(409, 'METODOLOGIA_HISTORICA_PENDIENTE', 'El envío no tiene una metodología histórica comprobada. Requiere conciliación técnica; no se usará la actual como sustituto.');
    return saved;
}
function dto(r: Reporte, real: string) {
    const hoy=fechaOperacion(r,real),cal=calendarioPrueba(r);
    const ctx = r.metodologia_id ? contextoMetodologiaSchema.parse(r.contexto) : null;
    const plazo = ctx ? plazoReporte(r.periodo_inicio, ctx, hoy) : null;
    return { ...(cal?{calendarioPrueba:cal}:{}),id: r.id, indicadorId: r.indicador_id, indicadorClave: r.indicadorClave, indicadorNombre: r.indicadorNombre,
        dependenciaId: r.dependencia_id, dependenciaNombre: r.dependenciaNombre, periodoInicio: r.periodo_inicio,
        valores: r.valores, observaciones: r.observaciones, estado: r.estado, version: r.version,evidencias:r.evidencias??{},
        creadoEn: r.creado_en, actualizadoEn: r.actualizado_en, motivoRevision: r.motivo_revision,
        metodologiaId: r.metodologia_id, metodologiaVersion: r.metodologiaVersion, fechaServidor: hoy,
        periodoFin: plazo?.fin ?? null,
        puedeAprobar: !!plazo?.puedeValidar && r.activo && r.estado === 'enviado',
        puedeObservar: r.estado === 'enviado',
        puedeCorregir: !!plazo?.capturaAbierta && r.activo && r.estado === 'observado',
        fuentes: ctx && r.fuentes_calculo ? fuentesLectura(fuentesEvaluacionSchema.parse(r.fuentes_calculo), ctx, r.dependencia_id) : null,
        variables: ctx?.variables.filter(v => responsableVariable(v,r.dependencia_id) && Object.hasOwn(r.valores, v.id)).map(v => ({
            id: v.id, codigo: v.codigo, descripcion: v.descripcion, unidadMedida: v.unidadMedida, tipoDato: v.tipoDato,consolidacion:v.consolidacion,
        })) ?? [] };
}
function snapshot(r: Reporte) {
    return { version: r.version, metodologiaId: r.metodologia_id, periodoInicio: r.periodo_inicio,
        valores: r.valores, observaciones: r.observaciones, estado: r.estado, creadoPor: r.creado_por, creadoEn: r.creado_en,
        revisadoPor: r.revisado_por, revisadoEn: r.revisado_en, motivoRevision: r.motivo_revision, actualizadoEn: r.actualizado_en,
        fuentesCalculo: r.fuentes_calculo ?? null,evidencias:r.evidencias??{} };
}
async function auditar(db: DB, actor: string, accion: string, antes: Reporte | null, despues: Reporte) {
    await db.query(`INSERT INTO auditoria_reportes (reporte_id,actor_id,accion,estado_anterior,estado_nuevo,detalle)
    VALUES ($1,$2,$3,$4,$5,$6::jsonb)`, [despues.id, actor, accion, antes?.estado ?? null, despues.estado,
        JSON.stringify({ anterior: antes ? snapshot(antes) : null, nuevo: snapshot(despues) })]);
}
function comprobarVersion(r: Reporte, version: number) {
    if (r.version !== version)
        throw new HttpError(409, 'REPORTE_DESACTUALIZADO', 'El reporte cambió. Recarga y comprueba su versión antes de continuar.');
}
async function calcular(db:DB,m: Metodologia, rows: Reporte[]) {
    if (rows.some(r => r.metodologia_id !== m.id))
        throw new HttpError(409, 'CONTEXTO_INCONSISTENTE', 'Las aportaciones no conservan la misma metodología. Requiere conciliación técnica.');
    const conciliaciones=m.contexto.variables.some(v=>v.consolidacion==='rectificacion')?await leerConciliaciones(db,rows[0]!.indicador_id,rows[0]!.periodo_inicio):[];
    const vigentes=conciliacionesVigentes(conciliaciones,rows);
    return {...calcularConjunto(m.regla, m.contexto, rows.map(r => ({ dependenciaId: r.dependencia_id, valores: r.valores, estado: r.estado })), fuentesConjunto(m, rows),vigentes),conciliaciones:vigentes,
      variablesConsolidadas:m.contexto.variables.filter(v=>idsPeriodicos(m.regla).includes(v.id)&&v.consolidacion==='rectificacion').map(v=>({id:v.id,codigo:v.codigo,descripcion:v.descripcion,tipoDato:v.tipoDato,unidadMedida:v.unidadMedida,versionConciliacion:conciliaciones.find(c=>c.variableId===v.id)?.version??0,
       aportes:v.dependencias?.map(d=>({dependenciaId:d.id,dependenciaNombre:d.nombre,valor:rows.find(r=>r.dependencia_id===d.id)?.valores[v.id]??null,documentoId:rows.find(r=>r.dependencia_id===d.id)?.evidencias?.[v.id]??null}))??[]}))};
}
function fuentesConjunto(m: Metodologia, rows: Reporte[]): FuentesEvaluacion {
    const first = rows[0]!;
    const fuentes = comprobarFuentes(first.fuentes_calculo, m.id, m.regla, m.contexto, first.periodo_inicio);
    if (rows.some(r => !isDeepStrictEqual(fuentes, comprobarFuentes(r.fuentes_calculo, m.id, m.regla, m.contexto, r.periodo_inicio)))) {
        throw new HttpError(409, 'FUENTES_INCONSISTENTES', 'Las aportaciones conservan fuentes automáticas diferentes.');
    }
    return fuentes;
}
async function metodologiaPeriodo(db: DB, id: string, periodo: string, rows: Reporte[]) {
    const metodologiaId = rows.length ? rows[0]!.metodologia_id : (await db.query<{ metodologia_id: string }>(`
      SELECT metodologia_id::text FROM activaciones_indicador
      WHERE indicador_id=$1 AND primer_periodo <= $2::date AND desactivado_en IS NULL
      ORDER BY primer_periodo DESC,id DESC LIMIT 1`, [id, periodo])).rows[0]?.metodologia_id ?? null;
    if (rows.some(r => r.metodologia_id !== metodologiaId)) throw new HttpError(409, 'CONTEXTO_INCONSISTENTE', 'Las aportaciones conservan contextos diferentes.');
    return metodologia(db, id, metodologiaId);
}
async function transaccion<T>(pool: Pool, work: (db: PoolClient) => Promise<T>): Promise<T> {
    const db = await pool.connect();
    try {
        await db.query('BEGIN');
        const result = await work(db);
        await db.query('COMMIT');
        return result;
    }
    catch (e) {
        await db.query('ROLLBACK');
        throw e;
    }
    finally {
        db.release();
    }
}
export async function reportesRoutes(app: FastifyInstance, options: {
    pool?: Pool;
}) {
    const manejarError = app.errorHandler;
    app.setErrorHandler<FastifyError>((error, request, reply) => {
        if (['42P01', '42703'].includes(error.code ?? '')) {
            return manejarError.call(app, new HttpError(503, 'OPERACION_NO_CONFIGURADA',
                'Falta preparar el esquema operativo. Comprueba SQL 011 y 012, y SQL 014 para fuentes automáticas, en la base del backend.'), request, reply);
        }
        return manejarError.call(app, error, request, reply);
    });
    app.addHook('onRequest', app.requireSession);
    const disponible = () => {
        if (!options.pool)
            throw new HttpError(503, 'REPORTES_NO_CONFIGURADOS', 'El servicio de reportes no está disponible.');
        return options.pool;
    };
    app.addHook('onSend', async (_request, reply, payload) => { reply.header('Cache-Control', 'no-store'); return payload; });
    app.get<{ Params: { indicadorId: string; periodoInicio: string } }>('/indicadores/:indicadorId/periodos/:periodoInicio/fuentes', {
        onRequest: requireRoles('captura'), schema: { params: enviarReporteSchema.pick({ indicadorId: true, periodoInicio: true }) },
    }, async request => {
        const db = disponible(), { indicadorId, periodoInicio } = request.params;
        const rows = await leerConjunto(db, indicadorId, periodoInicio);
        const m = await metodologiaPeriodo(db, indicadorId, periodoInicio, rows);
        if (!inicioPeriodoValido(periodoInicio, m.contexto.frecuencia)) throw new HttpError(422, 'PERIODO_INVALIDO', 'Selecciona un inicio de periodo natural.');
        const dep = request.usuario!.dependencia_id;
        if (!dep || !m.contexto.variables.some(v => idsPeriodicos(m.regla).includes(v.id) && responsableVariable(v,dep))) {
            throw new HttpError(403, 'SIN_VARIABLES_ASIGNADAS', 'No tienes entradas periódicas asignadas para este indicador.');
        }
        if (periodoInicio > fechaOperacion(await relojIndicador(db,indicadorId),await fechaServidor(db))) throw new HttpError(409, 'PERIODO_FUTURO', 'Las fuentes de Captura se consultan desde el inicio del periodo.');
        const fuentes = rows.length ? fuentesConjunto(m, rows) : await resolverFuentes(db, indicadorId, m.id, m.regla, m.contexto, periodoInicio);
        return { indicadorId, periodoInicio, metodologiaId: m.id, conservadas: rows.length > 0, ...fuentesLectura(fuentes, m.contexto, dep) };
    });
    app.post<{
        Body: z.infer<typeof enviarReporteSchema>;
    }>('/reportes', {
        onRequest: requireRoles('captura'), bodyLimit: 16384, schema: { body: enviarReporteSchema },
        config: { rateLimit: { max: 20, timeWindow: '10 minutes' } },
    }, async (request, reply) => {
        const pool = disponible(), datos = request.body, actor = request.usuario!;
        const dep = actor.dependencia_id;
        if (!dep)
            throw new HttpError(403, 'DEPENDENCIA_REQUERIDA', 'Tu cuenta necesita una dependencia activa.');
        const id = await transaccion(pool, async (db) => {
            const indicador = await bloquearIndicador(db, datos.indicadorId);
            if (!indicador.activo)
                throw new HttpError(409, 'INDICADOR_INACTIVO', 'El indicador no está activo.');
            const cal=calendarioPrueba(indicador);
            if(cal && datos.periodoInicio<cal.fechaAlta)throw new HttpError(422,'FECHA_ANTERIOR_AL_ALTA','El periodo de captura no puede ser anterior al alta del indicador de prueba.');
            const rows = await leerConjunto(db, datos.indicadorId, datos.periodoInicio);
            const existente = rows.find(r => r.dependencia_id === dep);
            const m = await metodologiaPeriodo(db, datos.indicadorId, datos.periodoInicio, rows);
            calcularConjunto(m.regla, m.contexto, []);
            if (!inicioPeriodoValido(datos.periodoInicio, m.contexto.frecuencia))
                throw new HttpError(422, 'PERIODO_INVALIDO', 'Selecciona un inicio de periodo natural válido.');
            const hoy = fechaOperacion(indicador,await fechaServidor(db)), plazo = plazoReporte(datos.periodoInicio, m.contexto, hoy);
            if (!plazo.capturaAbierta)
                throw new HttpError(409, 'CAPTURA_FUERA_DE_PLAZO', 'La captura está fuera del periodo permitido. Las correcciones posteriores al cierre siguen pendientes de autorización y plazo.');
            const propias = m.contexto.variables.filter(v => responsableVariable(v,dep) && idsPeriodicos(m.regla).includes(v.id));
            if (!propias.length)
                throw new HttpError(403, 'SIN_VARIABLES_ASIGNADAS', 'No tienes variables asignadas en este contexto.');
            if (Object.keys(datos.valores).length !== propias.length || propias.some(v => datos.valores[v.id] === undefined)) {
                throw new HttpError(422, 'CAPTURA_INCOMPLETA', 'Proporciona exactamente las variables asignadas a tu dependencia.');
            }
            for (const v of propias) {
                if (v.tipoDato === 'entero' && !new Decimal(datos.valores[v.id]!).isInteger())
                    throw new HttpError(422, 'TIPO_INVALIDO', 'Una variable requiere un entero.');
                if(v.consolidacion==='rectificacion'&&new Decimal(datos.valores[v.id]!).lt(0))throw new HttpError(422,'APORTE_NEGATIVO','Los aportes con rectificación de duplicados deben ser no negativos.');
            }
            const conEvidencia=propias.filter(v=>v.consolidacion==='rectificacion');
            if(Object.keys(datos.evidencias).length!==conEvidencia.length)throw new HttpError(422,'EVIDENCIAS_INCOMPLETAS','Adjunta exactamente un PDF para cada variable con rectificación de solapamiento.');
            for(const v of conEvidencia){const doc=(await db.query('SELECT id FROM documentos_operacion WHERE id=$1 AND indicador_id=$2 AND metodologia_id=$3 AND periodo_inicio=$4::date AND variable_id=$5 AND dependencia_id=$6 AND tipo=\'aporte\'',[datos.evidencias[v.id]??null,datos.indicadorId,m.id,datos.periodoInicio,v.id,dep])).rows[0];if(!doc)throw new HttpError(422,'EVIDENCIA_AJENA','Selecciona el PDF de tu dependencia para esta variable y periodo.');}
            const fuentes = rows.length ? fuentesConjunto(m, rows) : await resolverFuentes(db, datos.indicadorId, m.id, m.regla, m.contexto, datos.periodoInicio);
            if(!rows.length&&fuentes.acumulaciones?.some(a=>a.periodos.some(p=>p.valor===null))){
              const inicio=(await db.query<{inicio:string}>("SELECT to_char(min(primer_periodo),'YYYY-MM-DD') AS inicio FROM activaciones_indicador WHERE indicador_id=$1",[datos.indicadorId])).rows[0]!.inicio;
              if(fuentes.acumulaciones.some(a=>a.periodos.some(p=>p.valor===null&&p.periodoInicio<inicio)))throw new HttpError(409,'ANTECEDENTES_INICIALES_FALTANTES','Registra los antecedentes iniciales documentados de los periodos anteriores a la activación antes del primer envío acumulable.');
            }
            if ((await db.query('SELECT id FROM resultados_indicadores WHERE indicador_id=$1 AND periodo_inicio=$2::date', [datos.indicadorId, datos.periodoInicio])).rows.length)
                throw new HttpError(409, 'PERIODO_PUBLICADO', 'El periodo ya tiene un resultado oficial.');
            let reporteId: string;
            if (existente) {
                comprobarVersion(existente, datos.version);
                if (existente.estado !== 'observado')
                    throw new HttpError(409, 'REPORTE_NO_EDITABLE', 'Solo se puede corregir una aportación observada dentro de plazo.');
                await db.query(`UPDATE reportes_operativos SET valores=$2::jsonb,observaciones=$3,estado='enviado',
          version=version+1,revisado_por=NULL,revisado_en=NULL,motivo_revision=NULL,actualizado_en=now(),evidencias=$4::jsonb WHERE id=$1`, [existente.id, JSON.stringify(datos.valores), datos.observaciones,JSON.stringify(datos.evidencias)]);
                reporteId = existente.id;
            }
            else {
                if (datos.version !== 0)
                    throw new HttpError(409, 'REPORTE_DESACTUALIZADO', 'Recarga el estado del envío.');
                reporteId = (await db.query<{
                    id: string;
                }>(`INSERT INTO reportes_operativos
          (indicador_id,dependencia_id,periodo_inicio,valores,observaciones,creado_por,metodologia_id,fuentes_calculo,evidencias)
          VALUES ($1,$2,$3::date,$4::jsonb,$5,$6,$7,$8::jsonb,$9::jsonb) RETURNING id::text`, [datos.indicadorId, dep, datos.periodoInicio, JSON.stringify(datos.valores), datos.observaciones, actor.id, m.id, JSON.stringify(fuentes),JSON.stringify(datos.evidencias)])).rows[0]!.id;
            }
            await auditar(db, actor.id, existente ? 'reenviar' : 'enviar', existente ?? null, await leerReporte(db, reporteId));
            return reporteId;
        });
        const row = await leerReporte(pool, id);
        return reply.code(201).send({ ...dto(row, await fechaServidor(pool)), mensaje: 'Aportación enviada. Pendiente de revisión y validación conjunta cuando estén completas todas las aportaciones.' });
    });
    app.get<{
        Querystring: z.infer<typeof reportesPropiosSchema>;
    }>('/reportes', {
        onRequest: requireRoles('captura'), schema: { querystring: reportesPropiosSchema },
    }, async (request) => {
        const pool = disponible(), dep = request.usuario!.dependencia_id;
        if (!dep)
            throw new HttpError(403, 'DEPENDENCIA_REQUERIDA', 'Tu cuenta necesita una dependencia activa.');
        const hoy = await fechaServidor(pool), actual = request.query.periodo === 'actual', bandeja = request.query.periodo === 'bandeja', anteriores = request.query.periodo === 'anteriores';
        const meses = duracion("COALESCE(m.contexto->>'frecuencia',i.periodicidad)");
        const rows = (await pool.query<Reporte>(`SELECT ${columnas} ${tablas} WHERE r.dependencia_id=$1
      AND (${bandeja ? "r.estado='observado' OR" : ''} r.periodo_inicio ${actual || bandeja ? '=' : '<'} (date_trunc('year',coalesce(${fechaPruebaSQL},$2::date)) +
        make_interval(months => ((extract(month from coalesce(${fechaPruebaSQL},$2::date))::int-1)/(${meses}))*(${meses})))::date)
      AND ${anteriores ? "r.estado IN ('enviado','aprobado')" : 'true'}
      AND ($3::bigint IS NULL OR r.id < $3::bigint) AND ($4::text IS NULL OR translate(lower(concat_ws(' ',r.id::text,i.codigo,i.nombre)),'áéíóúüñ','aeiouun') LIKE '%' || $4 || '%')
      AND ($5::text IS NULL OR r.estado=$5)
      AND ($6::date IS NULL OR r.periodo_inicio >= $6::date)
      AND ($7::date IS NULL OR r.periodo_inicio < $7::date + INTERVAL '1 month')
      ORDER BY r.id DESC ${actual ? '' : 'LIMIT 51'}`, [dep, hoy, request.query.cursor ?? null,
        anteriores ? request.query.busqueda?.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[\\%_]/g,'\\$&') || null : null,
        anteriores ? request.query.estado ?? null : null,
        anteriores && request.query.desde ? request.query.desde+'-01' : null,
        anteriores && request.query.hasta ? request.query.hasta+'-01' : null])).rows;
        return { fechaServidor: hoy, reportes: (actual ? rows : rows.slice(0, 50)).map(r => dto(r, hoy)),
            siguienteCursor: !actual && rows.length > 50 ? rows[49]!.id : null };
    });
    app.get<{
        Querystring: z.infer<typeof bandejaRevisionSchema>;
    }>('/seguimiento/reportes', {
        onRequest: requireRoles('revision'), schema: { querystring: bandejaRevisionSchema },
    }, async (request) => {
        const pool = disponible(), hoy = await fechaServidor(pool);
        const rows = (await pool.query<Reporte>(`SELECT ${columnas} ${tablas} WHERE ($1::text='todos' OR r.estado=$1)
      AND ($2::bigint IS NULL OR r.id < $2::bigint) ORDER BY r.id DESC LIMIT 51`, [request.query.estado, request.query.cursor ?? null])).rows;
        return { reportes: rows.slice(0, 50).map(r => dto(r, hoy)), siguienteCursor: rows.length > 50 ? rows[49]!.id : null };
    });
    app.get<{Params: {id: string}; Querystring: z.infer<typeof paginaReportesSchema>}>('/reportes/:id/revisiones', {
        onRequest: requireRoles('captura', 'revision'), schema: {params: reporteParamsSchema, querystring: paginaReportesSchema},
    }, async request => {
        const pool = disponible(), r = await leerReporte(pool, request.params.id);
        if (request.usuario!.rol === 'captura' && r.dependencia_id !== request.usuario!.dependencia_id)
            throw new HttpError(403, 'REPORTE_AJENO', 'Solo puedes consultar las revisiones de los envíos de tu dependencia.');
        // El hilo pertenece a este reporte; no devolver snapshots completos ni fuentes internas.
        const rows = (await pool.query(`SELECT a.id::text, a.accion, a.creado_en AS fecha,
          coalesce(u.nombre,'Cuenta #' || a.actor_id::text) AS "actorNombre",
          a.detalle #>> '{anterior,version}' AS "versionRevisada",
          a.detalle #>> '{nuevo,version}' AS "versionResultado",
          CASE WHEN a.accion IN ('enviar','reenviar') THEN a.detalle #>> '{nuevo,observaciones}'
            ELSE a.detalle #>> '{nuevo,motivoRevision}' END AS motivo,
          a.detalle #> '{anterior,valores}' AS "valoresAnteriores",
          a.detalle #> '{nuevo,valores}' AS "valoresActuales"
          FROM auditoria_reportes a LEFT JOIN usuarios u ON u.id=a.actor_id
          WHERE a.reporte_id=$1 AND a.accion IN ('enviar','reenviar','observar','aprobar')
          AND ($2::bigint IS NULL OR a.id<$2::bigint) ORDER BY a.id DESC LIMIT 51`, [r.id, request.query.cursor ?? null])).rows;
        const contexto=contextoMetodologiaSchema.safeParse(r.contexto);
        return {revisiones: rows.slice(0, 50).map(evento=>({
            id:evento.id,accion:evento.accion,fecha:evento.fecha,actorNombre:evento.actorNombre,
            versionRevisada:evento.versionRevisada,versionResultado:evento.versionResultado,motivo:evento.motivo,
            perfil:['enviar','reenviar'].includes(evento.accion)?'captura':'revision',
            ...cambiosAuditados(evento.accion,evento.valoresAnteriores,evento.valoresActuales,contexto.success?contexto.data.variables:[]),
        })), siguienteCursor: rows.length > 50 ? rows[49]!.id : null};
    });
    app.get<{
        Params: {
            id: string;
        };
    }>('/seguimiento/reportes/:id', {
        onRequest: requireRoles('revision'), schema: { params: reporteParamsSchema },
    }, async (request) => { const pool = disponible(); return dto(await leerReporte(pool, request.params.id), await fechaServidor(pool)); });
    app.get<{
        Params: {
            id: string;
        };
    }>('/seguimiento/reportes/:id/previsualizacion', {
        onRequest: requireRoles('revision'), schema: { params: reporteParamsSchema },
    }, async (request) => {
        const pool = disponible(), r = await leerReporte(pool, request.params.id);
        const m = await metodologia(pool, r.indicador_id, r.metodologia_id);
        const rows = await leerConjunto(pool, r.indicador_id, r.periodo_inicio);
        const hoy = await fechaServidor(pool);
        let resultado;
        try {
            resultado = await calcular(pool,m, rows);
        }
        catch (e) {
            if (!(e instanceof HttpError) || ![409, 422].includes(e.statusCode))
                throw e;
            resultado = { estado: 'no_disponible', oficial: false, valor: null, semaforo: null, motivo: e.message, variablesFaltantes: [] };
        }
        return { ...resultado, periodoInicio: r.periodo_inicio, versionMetodologia: m.version,unidadResultado:m.contexto.unidadResultado,
            fuentes: fuentesLectura(fuentesConjunto(m, rows), m.contexto),
            aportaciones: rows.map(row => dto(row, hoy)),
            versionesConjunto: Object.fromEntries(rows.map(row => [row.id, row.version])) };
    });
    app.post<{
        Params: {
            id: string;
        };
        Body: z.infer<typeof revisionReporteSchema>;
    }>('/seguimiento/reportes/:id/revision', {
        onRequest: requireRoles('revision'), bodyLimit: 8192, schema: { params: reporteParamsSchema, body: revisionReporteSchema },
    }, async (request) => {
        const pool = disponible(), datos = request.body, actor = request.usuario!.id;
        return transaccion(pool, async (db) => {
            const localizado = await leerReporte(db, request.params.id);
            const indicador = await bloquearIndicador(db, localizado.indicador_id);
            const r = await leerReporte(db, request.params.id, true);
            comprobarVersion(r, datos.version);
            if (r.estado !== 'enviado')
                throw new HttpError(409, 'REPORTE_NO_REVISABLE', 'El reporte ya fue revisado. Recarga.');
            const hoy = fechaOperacion(indicador,await fechaServidor(db));
            if (datos.decision === 'observar') {
                await db.query(`UPDATE reportes_operativos SET estado='observado',version=version+1,revisado_por=$2,
          revisado_en=now(),motivo_revision=$3,actualizado_en=now() WHERE id=$1`, [r.id, actor, datos.motivo]);
                await auditar(db, actor, 'observar', r, await leerReporte(db, r.id));
                return { id: r.id, estado: 'observado', resultadoPublicado: false, mensaje: 'Aportación observada. Captura verá el motivo; solo podrá corregir dentro del plazo vigente.' };
            }
            const m = await metodologia(db, r.indicador_id, r.metodologia_id);
            if (!indicador.activo)
                throw new HttpError(409, 'INDICADOR_INACTIVO', 'No se puede validar un indicador inactivo.');
            if (!plazoReporte(r.periodo_inicio, m.contexto, hoy).puedeValidar)
                throw new HttpError(409, 'PERIODO_FUTURO', 'Solo se pueden validar periodos ya iniciados; deben estar completas todas las aportaciones.');
            const rows = await leerConjunto(db, r.indicador_id, r.periodo_inicio);
            if (Object.keys(datos.versionesConjunto).length !== rows.length || rows.some(row => datos.versionesConjunto[row.id] !== row.version)) {
                throw new HttpError(409, 'CONJUNTO_DESACTUALIZADO', 'Las aportaciones cambiaron. Comprueba de nuevo el conjunto antes de validar.');
            }
            const resultado = await calcular(db,m, rows);
            if (resultado.estado !== 'calculado')
                throw new HttpError(409, 'CONJUNTO_INCOMPLETO', resultado.motivo!);
            if (rows.some(row => row.estado !== 'enviado'))
                throw new HttpError(409, 'CONJUNTO_NO_REVISABLE', 'Hay aportaciones observadas o ya validadas.');
            // El indicador está bloqueado: comprobación, auditoría y publicación forman una sola transacción.
            for (const row of rows) {
                await db.query(`UPDATE reportes_operativos SET estado='aprobado',version=version+1,revisado_por=$2,
          revisado_en=now(),motivo_revision=$3,actualizado_en=now() WHERE id=$1`, [row.id, actor, datos.motivo || null]);
                await auditar(db, actor, 'aprobar', row, await leerReporte(db, row.id));
            }
            await db.query(`INSERT INTO resultados_indicadores
        (indicador_id,periodo_inicio,metodologia_id,version_metodologia,valor,semaforo,motivo,fuentes_calculo)
        VALUES ($1,$2::date,$3,$4,$5,$6,$7,$8::jsonb)`, [r.indicador_id, r.periodo_inicio, m.id, m.version, resultado.valor, resultado.semaforo, resultado.motivo, JSON.stringify({...fuentesConjunto(m, rows),...('valoresPeriodo' in resultado?{valoresPeriodo:resultado.valoresPeriodo}:{}),...('valoresEvaluados' in resultado?{valoresEvaluados:resultado.valoresEvaluados}:{}),...(resultado.conciliaciones.length?{conciliaciones:resultado.conciliaciones.map(({id,version,variableId,duplicados,valor,documentoId})=>({id,version,variableId,duplicados,valor,documentoId}))}:{})})]);
            return { id: r.id, estado: 'aprobado', resultadoPublicado: true, mensaje: 'Conjunto validado y resultado oficial publicado.' };
        });
    });
    app.get<{
        Querystring: z.infer<typeof resultadosQuerySchema>;
    }>('/resultados', {
        onRequest: requireRoles('captura', 'revision', 'administrador', 'consulta'), schema: { querystring: resultadosQuerySchema },
    }, async (request) => {
        const pool = disponible(), hoy = await fechaServidor(pool);
        const tope=(await pool.query<{hoy:string}>(`SELECT to_char(greatest($1::date,max(${fechaPruebaSQL})),'YYYY-MM-DD') AS hoy FROM indicadores i
          WHERE ($2::bigint IS NULL OR EXISTS(SELECT 1 FROM variables_indicador v WHERE v.indicador_id=i.id AND (v.dependencia_id=$2 OR EXISTS(SELECT 1 FROM variables_dependencias vd WHERE vd.variable_id=v.id AND vd.dependencia_id=$2))))`,[hoy,request.usuario!.rol==='captura'?request.usuario!.dependencia_id:null])).rows[0]?.hoy??hoy;
        const ultimo=new Date(tope+'T12:00:00Z');ultimo.setUTCMonth(ultimo.getUTCMonth()-1,1);
        const maximo = ultimo.toISOString().slice(0, 7), corte = request.query.corte ?? maximo;
        if (corte > maximo)
            throw new HttpError(422, 'CORTE_ABIERTO', 'Selecciona un corte mensual cerrado.');
        const dep = request.usuario!.rol === 'captura' ? request.usuario!.dependencia_id : null;
        if (request.usuario!.rol === 'captura' && !dep)
            throw new HttpError(403, 'DEPENDENCIA_REQUERIDA', 'Tu cuenta necesita una dependencia activa.');
        const meses = duracion("m.contexto->>'frecuencia'");
        const bloque = `(extract(month from $1::date)::int/(${meses})-1)*(${meses})`;
        const rows = (await pool.query(`SELECT DISTINCT ON (r.indicador_id) r.id::text AS "versionPublicacion",
      r.indicador_id::text AS "indicadorId",i.codigo AS "indicadorClave",i.nombre AS "indicadorNombre",
      to_char(r.periodo_inicio,'YYYY-MM-DD') AS "periodoInicio",r.version_metodologia AS "metodologiaVersion",
      r.valor,r.semaforo,r.motivo,r.calculado_en AS "calculadoEn",
      CASE WHEN to_jsonb(m)->'configuracion'->'semaforo'->>'tipo' IN ('porcentaje_meta', 'tendencia_meta')
        THEN to_jsonb(m)->'configuracion'->'semaforo'->>'meta' ELSE NULL END AS "metaEsperada",
      CASE WHEN m.tipo = 'porcentaje_parte_total' THEN m.verde_desde::text
        WHEN to_jsonb(m)->'configuracion'->'semaforo'->>'tipo' = 'bandas'
        THEN to_jsonb(m)->'configuracion'->'semaforo'->>'verde' ELSE NULL END AS "umbralVerde",
      m.contexto->>'unidadResultado' AS "unidadResultado"
      FROM resultados_indicadores r JOIN indicadores i ON i.id=r.indicador_id
      JOIN metodologias_indicador m ON m.id=r.metodologia_id
      WHERE r.periodo_inicio = (date_trunc('year',$1::date) +
        make_interval(months => ${bloque}))::date
      AND $1::date < date_trunc('month',coalesce(${fechaPruebaSQL},$3::date))
      AND ($2::bigint IS NULL OR EXISTS (SELECT 1 FROM variables_indicador v JOIN dependencias d ON d.id=$2::bigint
        WHERE v.indicador_id=r.indicador_id AND d.activo AND (v.dependencia_id=$2::bigint OR EXISTS(SELECT 1 FROM variables_dependencias vd WHERE vd.variable_id=v.id AND vd.dependencia_id=$2::bigint))))
      ORDER BY r.indicador_id,r.periodo_inicio DESC,r.id DESC`, [corte + '-01', dep, hoy])).rows;
        const incumplidos=(await pool.query(`SELECT c.indicador_id::text AS "indicadorId",i.codigo AS "indicadorClave",i.nombre AS "indicadorNombre",
          to_char(c.periodo_inicio,'YYYY-MM-DD') AS "periodoInicio",m.version AS "metodologiaVersion",
          NULL::text AS valor,'gris'::text AS semaforo,NULL::text AS "versionPublicacion",'incumplimiento'::text AS tipo,
          c.creado_en AS "calculadoEn",m.contexto->>'unidadResultado' AS "unidadResultado",
          EXISTS(SELECT 1 FROM recepciones_justificacion j JOIN documentos_justificacion d ON d.recepcion_id=j.id WHERE j.cierre_id=c.id) AS justificada
          FROM cierres_periodo c JOIN indicadores i ON i.id=c.indicador_id JOIN metodologias_indicador m ON m.id=c.metodologia_id
          WHERE c.estado='incumplido' AND c.periodo_inicio=(date_trunc('year',$1::date)+
            make_interval(months=>${bloque}))::date
          AND $1::date < date_trunc('month',coalesce(${fechaPruebaSQL},$3::date))
          AND NOT EXISTS(SELECT 1 FROM resultados_indicadores r WHERE r.indicador_id=c.indicador_id AND r.periodo_inicio=c.periodo_inicio)
          AND ($2::bigint IS NULL OR EXISTS(SELECT 1 FROM jsonb_array_elements(c.obligaciones) o WHERE (o->'dependenciaIds') ? $2::text))`,[corte+'-01',dep,hoy])).rows;
        return { corte, maximoCorte:maximo, resultados: [...rows,...incumplidos.map(r=>({...r,motivo:r.justificada?'Captura incompleta al cierre. Existe justificación documental; se conserva el gris.':'Captura incompleta al cierre. Sin justificación documental registrada.'}))] };
    });
}
