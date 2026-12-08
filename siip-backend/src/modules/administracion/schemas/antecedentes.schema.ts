import {z} from 'zod';
import {idSchema} from '../../auth/schemas/auth.schema.js';
import {fechaCalendario} from '../../indicadores/services/periodos.service.js';
import {entradaDecimalSchema} from '../../evaluacion/services/calculo.service.js';

export const guardarAntecedenteSchema = z.strictObject({
  metodologiaId: idSchema, variableId: idSchema.nullable(), periodoInicio: fechaCalendario,
  version: z.number().int().nonnegative().max(2147483646), valor: entradaDecimalSchema,
  unidadMedida: z.string().trim().min(1).max(200), fuente: z.string().trim().min(1).max(2000),
});
export const antecedenteSchema = guardarAntecedenteSchema.extend({
  id: idSchema, indicadorId: idSchema, autorizadoPor: idSchema, autorizadoEn: z.string(),
});
export type GuardarAntecedente = z.infer<typeof guardarAntecedenteSchema>;
export type Antecedente = z.infer<typeof antecedenteSchema>;
