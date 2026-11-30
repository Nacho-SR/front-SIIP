import { z } from 'zod';
import { entradaDecimalSchema as decimal } from '../services/calculo.service.js';

export const simulacionCalculoSchema = z.discriminatedUnion('tipo', [
  z.strictObject({ tipo: z.literal('cociente'), numerador: decimal, denominador: decimal, factor: decimal }),
  z.strictObject({ tipo: z.literal('variacion'), actual: decimal, anterior: decimal, factor: decimal }),
  z.strictObject({ tipo: z.literal('complemento'), base: decimal, parte: decimal, factor: decimal }),
  z.strictObject({ tipo: z.literal('crecimiento_real'), actual: decimal, anterior: decimal, inflacionPorcentual: decimal }),
]);
export const resultadoCalculoSchema = z.strictObject({ valor: z.string().nullable(),
  motivo: z.enum(['DENOMINADOR_CERO', 'BASE_CERO', 'AJUSTE_INFLACION_CERO']).nullable() });
export type SimulacionCalculo = z.infer<typeof simulacionCalculoSchema>;
