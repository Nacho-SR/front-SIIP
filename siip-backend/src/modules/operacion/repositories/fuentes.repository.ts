import type { Pool, PoolClient } from 'pg';
import { HttpError } from '../../../shared/http-error.js';
import {responsableVariable} from '../../indicadores/services/variables.service.js';
import {periodosAcumulacion} from '../../indicadores/services/acumulacion.service.js';
import {idsPeriodicos} from '../../indicadores/services/metodologia-configurable.service.js';
import { operandosCalculo } from '../../indicadores/schemas/regla-configurable.schema.js';
import type { ContextoMetodologia, ReglaMetodologia } from '../../indicadores/schemas/metodologia.schema.js';
import { periodoAnterior, periodoNatural, siguientePeriodo, type Frecuencia } from '../../indicadores/services/periodos.service.js';
import { fuentesEvaluacionSchema, type FuentesEvaluacion } from '../schemas/fuentes.schema.js';

type DB = Pool | PoolClient;
async function antecedenteInicial(db: DB, metodologiaId: string, variableId: string | null, periodo: string, unidad: string) {
  const row=(await db.query<{antecedenteId:string;versionAntecedente:number;valor:string;fuente:string;unidadMedida:string}>(`
    SELECT a.id::text AS "antecedenteId",a.version AS "versionAntecedente",a.valor::text,a.fuente,a.unidad_medida AS "unidadMedida"
    FROM antecedentes_iniciales a WHERE a.metodologia_id=$1 AND a.variable_id IS NOT DISTINCT FROM $2::bigint AND a.periodo_inicio=$3::date
      AND NOT EXISTS(SELECT 1 FROM activaciones_indicador act WHERE act.indicador_id=a.indicador_id AND act.primer_periodo<=a.periodo_inicio)
    ORDER BY a.version DESC LIMIT 1`,[metodologiaId,variableId,periodo])).rows[0];
  if(row && row.unidadMedida.trim().toLowerCase()!==unidad.trim().toLowerCase()) throw new HttpError(409,'ANTECEDENTE_INCOMPATIBLE','La unidad del antecedente inicial no coincide con esta metodología.');
  return row;
}
export async function minimoConReferencias(db: DB, regla: ReglaMetodologia, frecuencia: Frecuencia, minimo: string) {
  if (regla.tipo !== 'configurable') return minimo;
  const claves = [...new Set(Object.values(operandosCalculo(regla.calculo)).filter(o => o.origen === 'referencia').map(o => o.clave))];
  for (const clave of claves) {
    const row = (await db.query<{ desde: string | null }>(`SELECT to_char(min(v.vigente_desde), 'YYYY-MM-DD') AS desde
      FROM referencias_fijas f JOIN valores_referencia_fija v ON v.referencia_id=f.id WHERE f.clave=$1`, [clave])).rows[0];
    if (!row?.desde) throw new HttpError(409, 'REFERENCIA_NO_VIGENTE', `Registra y autoriza la referencia ${clave}.`);
    if (row.desde <= minimo) continue;
    const natural = periodoNatural(row.desde, frecuencia).inicio;
    const aplicable = natural < row.desde ? siguientePeriodo(row.desde, frecuencia) : natural;
    if (aplicable > minimo) minimo = aplicable;
  }
  return minimo;
}
export async function referenciasVigentes(db: DB, regla: ReglaMetodologia, contexto: ContextoMetodologia, periodo: string) {
  const operandos: FuentesEvaluacion['operandos'] = {};
  if (regla.tipo !== 'configurable') return operandos;
  for (const [campo, origen] of Object.entries(operandosCalculo(regla.calculo))) {
    if (origen.origen !== 'referencia') continue;
    const row = (await db.query<{ referenciaId: string; valorId: string; version: number; valor: string; fuente: string; vigenteDesde: string; unidadMedida: string }>(`
      SELECT f.id::text AS "referenciaId", v.id::text AS "valorId", v.version, v.valor::text, v.fuente,
        to_char(v.vigente_desde, 'YYYY-MM-DD') AS "vigenteDesde", f.unidad_medida AS "unidadMedida"
      FROM referencias_fijas f JOIN valores_referencia_fija v ON v.referencia_id=f.id
      WHERE f.clave=$1 AND v.vigente_desde <= $2::date ORDER BY v.vigente_desde DESC LIMIT 1`, [origen.clave, periodo])).rows[0];
    if (!row) throw new HttpError(409, 'REFERENCIA_NO_VIGENTE', `Registra y autoriza la referencia ${origen.clave} con vigencia aplicable al inicio ${periodo}.`);
    operandos[campo] = { origen: 'referencia', clave: origen.clave, ...row };
  }
  if (regla.calculo.tipo === 'porcentaje_parte_total') {
    const unidades = Object.entries(operandosCalculo(regla.calculo)).map(([campo, o]) => o.origen === 'referencia'
      ? (operandos[campo] as { unidadMedida: string }).unidadMedida : contexto.variables.find(v => v.id === o.variableId)?.unidadMedida);
    if (unidades.some(v => !v) || new Set(unidades.map(v => v!.trim().toLowerCase())).size !== 1) {
      throw new HttpError(422, 'UNIDADES_INCOMPATIBLES', 'Parte/total requiere entradas de la misma unidad, incluida la referencia fija.');
    }
  }
  return operandos;
}
async function valoresHistoricos(db:DB,indicadorId:string,metodologiaId:string,variableId:string,periodos:string[],campo:'valoresPeriodo'|'valoresEvaluados'){
 type Row={periodoInicio:string;valor:string|null;reporteId:string|null;versionReporte:number|null;resultadoId:string;canonico?:boolean};
 if(!periodos.length)return new Map<string,Row>();
 const rows=(await db.query<Row>(`
 SELECT CASE WHEN p.fuentes_calculo ? $5::text THEN p.fuentes_calculo->$5::text->>$3::text ELSE r.valores->>$3::text END AS valor,
   to_char(r.periodo_inicio,'YYYY-MM-DD') AS "periodoInicio",r.id::text AS "reporteId",r.version AS "versionReporte",p.id::text AS "resultadoId",p.fuentes_calculo ? $5::text AS canonico
 FROM reportes_operativos r JOIN resultados_indicadores p ON p.indicador_id=r.indicador_id AND p.periodo_inicio=r.periodo_inicio AND p.metodologia_id=r.metodologia_id
 WHERE r.indicador_id=$1 AND r.periodo_inicio=ANY($2::date[]) AND r.metodologia_id=$4 AND r.estado='aprobado' AND r.valores ? $3::text`,[indicadorId,periodos,variableId,metodologiaId,campo])).rows;
 const result=new Map<string,Row>();
 for(const row of rows){const anterior=result.get(row.periodoInicio);if(anterior&&(!row.canonico||!anterior.canonico||anterior.valor!==row.valor))throw new HttpError(409,'ANTECEDENTE_AMBIGUO','El antecedente tiene más de una aportación sin total consolidado conservado.');result.set(row.periodoInicio,row.canonico?{...row,reporteId:null,versionReporte:null}:row);}
 return result;
}
export async function resolverAcumulaciones(db:DB,indicadorId:string,metodologiaId:string,regla:ReglaMetodologia,contexto:ContextoMetodologia,periodo:string){
 if(contexto.acumulacion==='No acumulable')return undefined;
 const periodos=periodosAcumulacion(regla,contexto,periodo),acumulaciones:NonNullable<FuentesEvaluacion['acumulaciones']>=[];
 for(const v of contexto.variables.filter(v=>idsPeriodicos(regla).includes(v.id)&&v.modoAcumulacion==='dato_periodo')){
  const entradas:NonNullable<FuentesEvaluacion['acumulaciones']>[number]['periodos']=[];
  const reales=await valoresHistoricos(db,indicadorId,metodologiaId,v.id,periodos,'valoresPeriodo');
  const faltan=periodos.filter(p=>reales.get(p)?.valor==null);
  const iniciales=faltan.length?(await db.query<{periodoInicio:string;valor:string;antecedenteId:string;versionAntecedente:number;fuente:string;unidadMedida:string}>(`
    SELECT DISTINCT ON(a.periodo_inicio) to_char(a.periodo_inicio,'YYYY-MM-DD') AS "periodoInicio",a.valor::text,a.id::text AS "antecedenteId",a.version AS "versionAntecedente",a.fuente,a.unidad_medida AS "unidadMedida"
    FROM antecedentes_iniciales a WHERE a.metodologia_id=$1 AND a.variable_id=$2 AND a.periodo_inicio=ANY($3::date[])
      AND NOT EXISTS(SELECT 1 FROM activaciones_indicador act WHERE act.indicador_id=a.indicador_id AND act.primer_periodo<=a.periodo_inicio)
    ORDER BY a.periodo_inicio,a.version DESC`,[metodologiaId,v.id,faltan])).rows:[];
  const autorizados=new Map(iniciales.map(a=>[a.periodoInicio,a]));
  for(const p of periodos){
   const real=reales.get(p),inicial=autorizados.get(p);
   if(inicial&&inicial.unidadMedida.trim().toLowerCase()!==v.unidadMedida.trim().toLowerCase())throw new HttpError(409,'ANTECEDENTE_INCOMPATIBLE','La unidad del antecedente inicial no coincide con la entrada acumulable.');
   entradas.push({periodoInicio:p,valor:real?.valor??inicial?.valor??null,resultadoId:real?.resultadoId??null,...(inicial?{antecedenteId:inicial.antecedenteId,versionAntecedente:inicial.versionAntecedente,fuente:inicial.fuente}:{})});
  }
  acumulaciones.push({variableId:v.id,periodos:entradas});
 }
 return acumulaciones;
}
export async function resolverFuentes(db: DB, indicadorId: string, metodologiaId: string, regla: ReglaMetodologia, contexto: ContextoMetodologia, periodo: string): Promise<FuentesEvaluacion> {
  const fuentes: FuentesEvaluacion = { version: 1, metodologiaId, periodoInicio: periodo,
    operandos: await referenciasVigentes(db, regla, contexto, periodo), historial: [] };
  const acumulaciones=await resolverAcumulaciones(db,indicadorId,metodologiaId,regla,contexto,periodo);if(acumulaciones)fuentes.acumulaciones=acumulaciones;
  if (regla.tipo !== 'configurable') return fuentes;
  for (const [campo, origen] of Object.entries(operandosCalculo(regla.calculo))) {
    if (origen.origen !== 'historica') continue;
    const anterior = periodoAnterior(periodo, contexto.frecuencia, origen.periodo === 'mismo_periodo_anio_anterior');
    const row=(await valoresHistoricos(db,indicadorId,metodologiaId,origen.variableId,[anterior],'valoresEvaluados')).get(anterior);
    const inicial=row?.valor == null ? await antecedenteInicial(db,metodologiaId,origen.variableId,anterior,contexto.variables.find(v=>v.id===origen.variableId)!.unidadMedida) : undefined;
    fuentes.operandos[campo] = { origen: 'historica', variableId: origen.variableId, periodoInicio: anterior,
      valor: row?.valor ?? null, reporteId: row?.reporteId ?? null, versionReporte: row?.versionReporte ?? null, resultadoId: row?.resultadoId ?? null };
    if(inicial) fuentes.operandos[campo]={...fuentes.operandos[campo],valor:inicial.valor,antecedenteId:inicial.antecedenteId,versionAntecedente:inicial.versionAntecedente,fuente:inicial.fuente};
  }
  if (regla.semaforo.tipo === 'tendencia_meta' || regla.semaforo.tipo === 'comparacion_anterior') {
    let anterior = periodo;
    const cantidad = regla.semaforo.tipo === 'comparacion_anterior' ? 1 : 3;
    for (let i = 0; i < cantidad; i++) {
      anterior = periodoAnterior(anterior, contexto.frecuencia);
      const row = (await db.query<{ resultadoId: string; valor: string | null }>(`SELECT id::text AS "resultadoId", valor
        FROM resultados_indicadores WHERE indicador_id=$1 AND periodo_inicio=$2::date AND metodologia_id=$3`, [indicadorId, anterior, metodologiaId])).rows[0];
      const inicial=row?.valor == null ? await antecedenteInicial(db,metodologiaId,null,anterior,contexto.unidadResultado) : undefined;
      if (row?.valor != null) fuentes.historial.unshift({ ...row, valor: row.valor, periodoInicio: anterior });
      else if(inicial) fuentes.historial.unshift({resultadoId:null,periodoInicio:anterior,valor:inicial.valor,antecedenteId:inicial.antecedenteId,versionAntecedente:inicial.versionAntecedente,fuente:inicial.fuente});
      else break;
    }
  }
  return fuentesEvaluacionSchema.parse(fuentes);
}
export function comprobarFuentes(datos: unknown, metodologiaId: string, regla: ReglaMetodologia, contexto: ContextoMetodologia, periodo: string): FuentesEvaluacion {
  const esperadas = regla.tipo === 'configurable' ? Object.entries(operandosCalculo(regla.calculo)).filter(([, o]) => o.origen !== 'periodica') : [];
  const requiereHistorial = regla.tipo === 'configurable' && ['tendencia_meta', 'comparacion_anterior'].includes(regla.semaforo.tipo);
  if (datos == null && !esperadas.length && !requiereHistorial&&contexto.acumulacion==='No acumulable') return { version: 1, metodologiaId, periodoInicio: periodo, operandos: {}, historial: [] };
  const parsed = fuentesEvaluacionSchema.safeParse(datos);
  if (!parsed.success) throw new HttpError(409, 'FUENTES_HISTORICAS_PENDIENTES', 'El envío no conserva sus fuentes automáticas. Requiere conciliación; no se usarán los valores actuales como sustituto.');
  const fuentes = parsed.data;
  if(contexto.acumulacion!=='No acumulable'){
   const periodos=periodosAcumulacion(regla,contexto,periodo),ids=contexto.variables.filter(v=>idsPeriodicos(regla).includes(v.id)&&v.modoAcumulacion==='dato_periodo').map(v=>v.id);
   if(fuentes.acumulaciones?.length!==ids.length||ids.some(id=>!fuentes.acumulaciones?.some(a=>a.variableId===id&&a.periodos.length===periodos.length&&a.periodos.every((p,i)=>p.periodoInicio===periodos[i]))))throw new HttpError(409,'ACUMULACION_INCONSISTENTE','Los antecedentes acumulables no corresponden al bloque y entradas del periodo.');
  }
  if (fuentes.metodologiaId !== metodologiaId || fuentes.periodoInicio !== periodo || Object.keys(fuentes.operandos).length !== esperadas.length
    || esperadas.some(([campo, o]) => {
      const f = fuentes.operandos[campo];
      return !f || f.origen !== o.origen || (o.origen === 'referencia' ? f.origen !== 'referencia' || f.clave !== o.clave || f.vigenteDesde > periodo
        : o.origen === 'historica' && (f.origen !== 'historica' || f.variableId !== o.variableId || f.periodoInicio !== periodoAnterior(periodo, contexto.frecuencia, o.periodo === 'mismo_periodo_anio_anterior')));
    })) throw new HttpError(409, 'FUENTES_INCONSISTENTES', 'Las fuentes conservadas no corresponden a esta metodología y periodo.');
  let anterior = periodo;
  for (const h of [...fuentes.historial].reverse()) {
    anterior = periodoAnterior(anterior, contexto.frecuencia);
    if (h.periodoInicio !== anterior) throw new HttpError(409, 'HISTORIAL_NO_CONTIGUO', 'El historial conservado no es contiguo.');
  }
  return fuentes;
}
export function fuentesLectura(fuentes: FuentesEvaluacion, contexto: ContextoMetodologia, dependenciaId?: string) {
  return {
    referencias: Object.entries(fuentes.operandos).filter(([, f]) => f.origen === 'referencia').map(([campo, f]) => ({ campo, ...f })),
    antecedentes: Object.entries(fuentes.operandos).filter(([, f]) => f.origen === 'historica').map(([campo, f]) => {
      if (f.origen !== 'historica') throw new Error('Origen inválido');
      const variable = contexto.variables.find(v => v.id === f.variableId);
      const reservado = dependenciaId !== undefined && (!variable||!responsableVariable(variable,dependenciaId));
      return { campo, variable: variable?.codigo ?? '', periodoInicio: f.periodoInicio, reservado, valor: reservado ? null : f.valor,
        antecedenteId: reservado ? undefined : f.antecedenteId, versionAntecedente: reservado ? undefined : f.versionAntecedente, fuente: reservado ? undefined : f.fuente };
    }),
    historial: fuentes.historial,
    acumulaciones:fuentes.acumulaciones?.filter(a=>dependenciaId===undefined||contexto.variables.some(v=>v.id===a.variableId&&responsableVariable(v,dependenciaId))).map(a=>({...a,variable:contexto.variables.find(v=>v.id===a.variableId)?.codigo??''})),
  };
}
