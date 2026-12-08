import { z } from 'zod';
import { idSchema } from '../../auth/schemas/auth.schema.js';
import { entradaDecimalSchema } from '../../evaluacion/services/calculo.service.js';

const fechaSchema = z.iso.date().refine(v => !v.startsWith('0000'), 'Selecciona una fecha válida.');
const valorInput = {
  valor: entradaDecimalSchema,
  fuente: z.string().trim().min(1).max(2000),
  vigenteDesde: fechaSchema,
};
export const crearReferenciaSchema = z.strictObject({
  clave: z.string().trim().toUpperCase().regex(/^[A-Z][A-Z0-9_]{0,99}$/),
  nombre: z.string().trim().min(1).max(300),
  unidadMedida: z.string().trim().min(1).max(200),
  ...valorInput,
});
export const agregarValorSchema = z.strictObject({
  version: z.number().int().positive().max(2147483646),
  ...valorInput,
});
export const valorReferenciaSchema = z.object({
  id: idSchema, version: z.number().int().positive(), ...valorInput,
  autorizadoPor: idSchema, autorizadoEn: z.string(),
});
export const referenciaSchema = z.object({
  id: idSchema, clave: z.string(), nombre: z.string(), unidadMedida: z.string(),
  ultimaVersion: valorReferenciaSchema,
});
export const historialReferenciaSchema = referenciaSchema.extend({
  valores: z.array(valorReferenciaSchema).max(100),
});
export type CrearReferencia = z.infer<typeof crearReferenciaSchema>;
export type AgregarValor = z.infer<typeof agregarValorSchema>;
export type ValorReferencia = z.infer<typeof valorReferenciaSchema>;
export type Referencia = z.infer<typeof referenciaSchema>;
export type HistorialReferencia = z.infer<typeof historialReferenciaSchema>;
