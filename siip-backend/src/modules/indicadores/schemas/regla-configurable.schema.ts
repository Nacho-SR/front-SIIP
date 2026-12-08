import { z } from 'zod';
import { Decimal } from 'decimal.js';
import { idSchema } from '../../auth/schemas/auth.schema.js';
import { entradaDecimalSchema as decimal } from '../../evaluacion/services/calculo.service.js';

export const origenOperandoSchema = z.discriminatedUnion('origen', [
  z.strictObject({ origen: z.literal('periodica'), variableId: idSchema }),
  z.strictObject({ origen: z.literal('historica'), variableId: idSchema,
    periodo: z.enum(['periodo_anterior', 'mismo_periodo_anio_anterior']) }),
  z.strictObject({ origen: z.literal('referencia'), clave: z.string().trim().min(1).max(100) }),
]);
const origen = origenOperandoSchema;
export const calculoConfigurableSchema = z.discriminatedUnion('tipo', [
  z.strictObject({ tipo: z.literal('porcentaje_parte_total'), numerador: origen, denominador: origen }),
  z.strictObject({ tipo: z.literal('cociente'), numerador: origen, denominador: origen, factor: decimal }),
  z.strictObject({ tipo: z.literal('variacion'), actual: origen, anterior: origen, factor: decimal }),
  z.strictObject({ tipo: z.literal('complemento'), base: origen, parte: origen, factor: decimal }),
  z.strictObject({ tipo: z.literal('crecimiento_real'), actual: origen, anterior: origen, inflacion: origen }),
  z.strictObject({ tipo: z.literal('directo'), variable: origen }),
  z.strictObject({ tipo: z.literal('suma'), sumandos: z.array(origen).min(2).max(50) }),
]);
const umbrales = { amarillo: decimal, verde: decimal, incluyeAmarillo: z.boolean(), incluyeVerde: z.boolean() };
export const semaforoConfigurableSchema = z.discriminatedUnion('tipo', [
  z.strictObject({ tipo: z.literal('bandas'), sentido: z.enum(['ascendente', 'descendente']), ...umbrales }),
  z.strictObject({ tipo: z.literal('porcentaje_meta'), meta: decimal.refine(v => decimal.safeParse(v).success && new Decimal(v).gt(0), 'La meta debe ser positiva.'), ...umbrales }),
  z.strictObject({ tipo: z.literal('tendencia_meta'), meta: decimal.nullable(), incrementosVerde: z.literal(2),
    noIncrementosAmarillo: z.literal(2), noIncrementosRojo: z.literal(3), secuenciasMixtas: z.literal('pendiente') }),
  z.strictObject({ tipo: z.literal('comparacion_anterior'), incrementoMaximoAmarillo: decimal.refine(v => decimal.safeParse(v).success && new Decimal(v).gte(0), 'El incremento debe ser no negativo.'), ceroEsVerde: z.literal(true) }),
]).superRefine((s, ctx) => {
  if (s.tipo !== 'bandas' && s.tipo !== 'porcentaje_meta') return;
  if (!decimal.safeParse(s.amarillo).success || !decimal.safeParse(s.verde).success) return;
  const amarillo = new Decimal(s.amarillo), verde = new Decimal(s.verde);
  if (s.tipo === 'bandas' && s.sentido === 'descendente' ? !verde.lt(amarillo) : !verde.gt(amarillo)) {
    ctx.addIssue({ code: 'custom', message: 'Ordena los umbrales según el sentido del semáforo.' });
  }
  if (s.tipo === 'porcentaje_meta' && (amarillo.lt(0) || verde.gt(100))) {
    ctx.addIssue({ code: 'custom', message: 'Los porcentajes de meta deben estar entre 0 y 100.' });
  }
});
export const reglaConfigurableSchema = z.strictObject({ tipo: z.literal('configurable'),
  calculo: calculoConfigurableSchema, semaforo: semaforoConfigurableSchema,
  acumulacion:z.strictObject({meses:z.number().int().min(2).max(1200).refine(n=>[2,3,6].includes(n)||n%12===0),inicioBloque:z.iso.date()}).optional() });
export type OrigenOperando = z.infer<typeof origenOperandoSchema>;
export type CalculoConfigurable = z.infer<typeof calculoConfigurableSchema>;
export type SemaforoConfigurable = z.infer<typeof semaforoConfigurableSchema>;
export type ReglaConfigurable = z.infer<typeof reglaConfigurableSchema>;

export function operandosCalculo(calculo: CalculoConfigurable): Record<string, OrigenOperando> {
  switch (calculo.tipo) {
    case 'porcentaje_parte_total': case 'cociente': return { numerador: calculo.numerador, denominador: calculo.denominador };
    case 'variacion': return { actual: calculo.actual, anterior: calculo.anterior };
    case 'complemento': return { base: calculo.base, parte: calculo.parte };
    case 'crecimiento_real': return { actual: calculo.actual, anterior: calculo.anterior, inflacion: calculo.inflacion };
    case 'directo': return { variable: calculo.variable };
    case 'suma': return Object.fromEntries(calculo.sumandos.map((o, i) => [`sumando${i + 1}`, o]));
  }
}
