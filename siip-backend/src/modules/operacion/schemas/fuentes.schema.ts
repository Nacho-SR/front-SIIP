import { z } from 'zod';
import { idSchema } from '../../auth/schemas/auth.schema.js';
import { entradaDecimalSchema } from '../../evaluacion/services/calculo.service.js';

const fecha = z.iso.date();
export const fuentesEvaluacionSchema = z.strictObject({
  version: z.literal(1), metodologiaId: idSchema, periodoInicio: fecha,
  operandos: z.record(z.string().regex(/^[A-Za-z][A-Za-z0-9_]{0,39}$/), z.discriminatedUnion('origen', [
    z.strictObject({ origen: z.literal('referencia'), clave: z.string().max(100), referenciaId: idSchema,
      valorId: idSchema, version: z.number().int().positive(), valor: entradaDecimalSchema,
      fuente: z.string().max(2000), vigenteDesde: fecha, unidadMedida: z.string().max(200) }),
    z.strictObject({ origen: z.literal('historica'), variableId: idSchema, periodoInicio: fecha,
      valor: entradaDecimalSchema.nullable(), reporteId: idSchema.nullable(), versionReporte: z.number().int().positive().nullable(), resultadoId: idSchema.nullable(),
      antecedenteId: idSchema.optional(), versionAntecedente: z.number().int().positive().optional(), fuente: z.string().max(2000).optional() }),
  ])).refine(v => Object.keys(v).length <= 50),
  historial: z.array(z.strictObject({ resultadoId: idSchema.nullable(), periodoInicio: fecha,
    antecedenteId: idSchema.optional(), versionAntecedente: z.number().int().positive().optional(), fuente: z.string().max(2000).optional(),
    valor: z.string().max(256).regex(/^-?(?:0|[1-9]\d*)(?:\.\d+)?$/) })).max(3),
  acumulaciones:z.array(z.strictObject({variableId:idSchema,periodos:z.array(z.strictObject({periodoInicio:fecha,valor:entradaDecimalSchema.nullable(),resultadoId:idSchema.nullable(),antecedenteId:idSchema.optional(),versionAntecedente:z.number().int().positive().optional(),fuente:z.string().max(2000).optional()})).max(1200)})).max(50).optional(),
  valoresPeriodo:z.record(idSchema,entradaDecimalSchema).optional(),
  valoresEvaluados:z.record(idSchema,entradaDecimalSchema).optional(),
  conciliaciones:z.array(z.strictObject({id:idSchema,version:z.number().int().positive(),variableId:idSchema,duplicados:entradaDecimalSchema,valor:entradaDecimalSchema,documentoId:idSchema})).max(50).optional(),
});
export type FuentesEvaluacion = z.infer<typeof fuentesEvaluacionSchema>;
