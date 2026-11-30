import { calcularCociente, calcularVariacion, calcularComplemento, calcularCrecimientoReal } from './calculo.service.js';
import { simulacionCalculoSchema, type SimulacionCalculo } from '../schemas/simulacion.schema.js';

export function simularCalculo(input: SimulacionCalculo) {
  const data = simulacionCalculoSchema.parse(input);
  switch (data.tipo) {
    case 'cociente': return calcularCociente({ numerador: data.numerador, denominador: data.denominador, factor: data.factor });
    case 'variacion': return calcularVariacion({ actual: data.actual, anterior: data.anterior, factor: data.factor });
    case 'complemento': return calcularComplemento({ base: data.base, parte: data.parte, factor: data.factor });
    case 'crecimiento_real': return calcularCrecimientoReal({ actual: data.actual, anterior: data.anterior, inflacionPorcentual: data.inflacionPorcentual });
  }
}
