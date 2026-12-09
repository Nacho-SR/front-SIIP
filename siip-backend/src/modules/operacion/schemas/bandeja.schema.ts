import { z } from 'zod';
import {calendarioPruebaSchema} from '../../../shared/indicadores-prueba.js';
import { idSchema } from '../../auth/schemas/auth.schema.js';
import { variableSchema } from '../../indicadores/schemas/variables.schema.js';
import { ZONA_HORARIA } from '../../indicadores/services/periodos.service.js';

export const variableAsignadaSchema = variableSchema.pick({
  id: true, codigo: true, descripcion: true, unidadMedida: true, tipoDato: true,
}).strip();
export const variableOperativaSchema=variableAsignadaSchema.extend({consolidacion:z.enum(['suma','rectificacion']).optional(),modoAcumulacion:z.enum(['dato_periodo','total_acumulado']).optional()});
export const indicadorAsignadoSchema = z.object({
  id: idSchema, clave: z.string(), nombre: z.string(), agrupacion: z.string(), familia: z.string(),
  frecuencia: z.enum(['Mensual', 'Trimestral', 'Semestral', 'Anual']),
  tieneReferenciasFijas: z.boolean().optional(),
  calendarioPrueba:calendarioPruebaSchema.optional(),
  activo: z.boolean(), primerPeriodo: z.iso.date().nullable(),
  periodoActual: z.object({ inicio: z.iso.date(), fin: z.iso.date() }),
  variables: z.array(variableOperativaSchema).min(1),
});
export const bandejaCapturaSchema = z.object({
  dependencia: z.object({ id: idSchema, clave: z.string(), nombre: z.string() }),
  fechaServidor: z.iso.date(), zonaHoraria: z.literal(ZONA_HORARIA),
  indicadores: z.array(indicadorAsignadoSchema),
});
export type VariableAsignada = z.infer<typeof variableOperativaSchema>;
export type IndicadorAsignado = z.infer<typeof indicadorAsignadoSchema>;
export type BandejaCaptura = z.infer<typeof bandejaCapturaSchema>;
