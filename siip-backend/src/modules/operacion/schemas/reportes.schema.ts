import { z } from 'zod';
import { idSchema } from '../../auth/schemas/auth.schema.js';
import { entradaDecimalSchema } from '../../evaluacion/services/calculo.service.js';
import { fechaCalendario } from '../../indicadores/services/periodos.service.js';
export const versionReporteSchema = z.number().int().nonnegative().max(2147483646);
export const enviarReporteSchema = z.strictObject({
    indicadorId: idSchema, periodoInicio: fechaCalendario, version: versionReporteSchema.default(0),
    valores: z.record(idSchema, entradaDecimalSchema).refine(v => Object.keys(v).length > 0 && Object.keys(v).length <= 50),
    observaciones: z.string().max(2000).default(''),
    evidencias:z.record(idSchema,idSchema).refine(v=>Object.keys(v).length<=50).default({}),
});
export const revisionReporteSchema = z.strictObject({
    version: versionReporteSchema, decision: z.enum(['aprobar', 'observar']), motivo: z.string().trim().max(2000).default(''),
    versionesConjunto: z.record(idSchema, versionReporteSchema).refine(v => Object.keys(v).length <= 50).default({}),
}).refine(v => v.decision !== 'observar' || !!v.motivo, { path: ['motivo'], message: 'Indica el motivo de la observación.' })
    .refine(v => v.decision !== 'aprobar' || Object.keys(v.versionesConjunto).length > 0, { path: ['versionesConjunto'], message: 'Comprueba las versiones de todas las aportaciones antes de validar.' });
export const reporteParamsSchema = z.strictObject({ id: idSchema });
export const paginaReportesSchema = z.strictObject({ cursor: idSchema.optional() });
export const bandejaRevisionSchema = paginaReportesSchema.extend({ estado: z.enum(['enviado', 'observado', 'aprobado', 'todos']).default('enviado') });
const mesSchema = z.string().regex(/^(?:19|[2-9]\d)\d{2}-(?:0[1-9]|1[0-2])$/);
export const reportesPropiosSchema = paginaReportesSchema.extend({
    periodo: z.enum(['actual', 'anteriores', 'bandeja']).default('actual'),
    busqueda: z.string().trim().max(200).optional(), estado: z.enum(['enviado','aprobado']).optional(),
    desde: mesSchema.optional(), hasta: mesSchema.optional(),
}).refine(v=>!v.desde || !v.hasta || v.desde<=v.hasta,{path:['hasta'],message:'El periodo final debe ser igual o posterior al inicial.'});
export const resultadosQuerySchema = z.strictObject({ corte: z.string().regex(/^(?:19|[2-9]\d)\d{2}-(?:0[1-9]|1[0-2])$/).optional() });
