import { Decimal } from 'decimal.js';
import { HttpError } from '../../../shared/http-error.js';
import { calcularCociente, calcularVariacion, calcularComplemento, calcularCrecimientoReal } from '../../evaluacion/services/calculo.service.js';
import { simulacionConfigurableSchema } from '../schemas/metodologia.schema.js';
import { operandosCalculo, type SemaforoConfigurable } from '../schemas/regla-configurable.schema.js';
import type { z } from 'zod';
import type { ContextoMetodologia, ReglaMetodologia } from '../schemas/metodologia.schema.js';
const D = Decimal.clone({ precision: 100, rounding: Decimal.ROUND_HALF_UP });

export function pendientesMetodologia(regla: ReglaMetodologia, contexto: ContextoMetodologia): string[] {
  const pendientes: string[] = [];
  if (contexto.variables.some(v => v.tipoVariable && v.tipoVariable !== 'actualizacion_periodica')) {
    pendientes.push('La clasificación contiene variables fijas, calculadas o consolidadas. No pueden solicitarse como captura periódica; falta integrar su origen automático.');
  }
  if (regla.tipo !== 'configurable') return pendientes;
  const fuentes = Object.values(operandosCalculo(regla.calculo));
  if (fuentes.some(f => f.origen !== 'periodica')) pendientes.push('Falta integrar la recuperación automática de antecedentes o referencias; no se solicitarán como captura manual.');
  if (regla.semaforo.tipo === 'tendencia_meta' || regla.semaforo.tipo === 'comparacion_anterior') pendientes.push('Falta integrar el historial validado y contiguo para este semáforo. Las secuencias mixtas siguen pendientes de conciliación.');
  if (regla.calculo.tipo !== 'porcentaje_parte_total' || regla.semaforo.tipo !== 'bandas'
    || regla.semaforo.sentido !== 'ascendente' || new D(regla.semaforo.amarillo).lt(0) || new D(regla.semaforo.verde).gt(100)
    || contexto.unidadResultado !== '%' || contexto.sentido !== 'Ascendente' || contexto.acumulacion !== 'No acumulable'
    || contexto.variables.length !== 2 || !contexto.variables.every(v => v.tipoDato === 'entero')
    || contexto.variables[0]?.unidadMedida.trim().toLowerCase() !== contexto.variables[1]?.unidadMedida.trim().toLowerCase()) {
    pendientes.push('La configuración está preparada. Su activación requiere integrar y validar los rangos, unidades y operación de este tipo de cálculo/semáforo.');
  }
  return pendientes;
}

function porBandas(valor: Decimal, s: { amarillo: string; verde: string; incluyeAmarillo: boolean; incluyeVerde: boolean }, descendente = false) {
  const cumple = (umbral: string, incluye: boolean) => descendente
    ? (incluye ? valor.lte(umbral) : valor.lt(umbral)) : (incluye ? valor.gte(umbral) : valor.gt(umbral));
  return cumple(s.verde, s.incluyeVerde) ? 'verde' as const
    : cumple(s.amarillo, s.incluyeAmarillo) ? 'amarillo' as const : 'rojo' as const;
}
export function evaluarSemaforo(valor: string, regla: SemaforoConfigurable, historial: string[]) {
  const actual = new D(valor);
  switch (regla.tipo) {
    case 'bandas': return { semaforo: porBandas(actual, regla, regla.sentido === 'descendente'), motivo: null };
    case 'porcentaje_meta':
      return { semaforo: porBandas(actual.times(100).div(regla.meta), regla), motivo: null };
    case 'comparacion_anterior': {
      if (actual.isZero()) return { semaforo: 'verde' as const, motivo: null };
      const anterior = historial.at(-1);
      if (anterior === undefined) return { semaforo: null, motivo: 'HISTORIAL_INSUFICIENTE' as const };
      const cambio = actual.minus(anterior);
      return { semaforo: cambio.lt(0) ? 'verde' as const
        : cambio.lte(regla.incrementoMaximoAmarillo) ? 'amarillo' as const : 'rojo' as const, motivo: null };
    }
    case 'tendencia_meta': {
      if (regla.meta !== null && actual.gte(regla.meta)) return { semaforo: 'verde' as const, motivo: null };
      const valores = [...historial.map(v => new D(v)), actual];
      const cambios = valores.slice(1).map((v, i) => v.comparedTo(valores[i]!));
      if (cambios.length >= 2 && cambios.slice(-2).every(c => c > 0)) return { semaforo: 'verde' as const, motivo: null };
      if (cambios.length >= 3 && cambios.slice(-3).every(c => c <= 0)) return { semaforo: 'rojo' as const, motivo: null };
      if (cambios.length >= 2 && cambios.slice(-2).every(c => c <= 0)) return { semaforo: 'amarillo' as const, motivo: null };
      return { semaforo: null, motivo: cambios.length < 2 ? 'HISTORIAL_INSUFICIENTE' as const : 'REGLA_PENDIENTE' as const };
    }
  }
}
export function simularMetodologiaConfigurable(input: z.input<typeof simulacionConfigurableSchema>) {
  const data = simulacionConfigurableSchema.parse(input), calculo = data.regla.calculo, v = data.valores;
  const campos = Object.keys(operandosCalculo(calculo));
  if (Object.keys(v).length !== campos.length || campos.some(c => v[c] === undefined)) {
    throw new HttpError(422, 'OPERANDOS_INCOMPLETOS', 'Proporciona exactamente los valores de prueba del cálculo seleccionado.');
  }
  let resultado: { valor: string | null; motivo: 'DENOMINADOR_CERO' | 'BASE_CERO' | 'AJUSTE_INFLACION_CERO' | null };
  switch (calculo.tipo) {
    case 'porcentaje_parte_total': {
      const n = new D(v.numerador!), d = new D(v.denominador!);
      if (![n, d].every(x => x.isInteger() && x.gte(0) && x.lte(Number.MAX_SAFE_INTEGER)) || n.gt(d)) {
        throw new HttpError(422, 'CONTEOS_NO_VALIDOS', 'Parte/total requiere conteos enteros seguros no negativos y una parte que no supere el total.');
      }
      resultado = calcularCociente({ numerador: v.numerador!, denominador: v.denominador!, factor: '100' }); break;
    }
    case 'cociente': resultado = calcularCociente({ numerador: v.numerador!, denominador: v.denominador!, factor: calculo.factor }); break;
    case 'variacion': resultado = calcularVariacion({ actual: v.actual!, anterior: v.anterior!, factor: calculo.factor }); break;
    case 'complemento': resultado = calcularComplemento({ base: v.base!, parte: v.parte!, factor: calculo.factor }); break;
    case 'crecimiento_real': resultado = calcularCrecimientoReal({ actual: v.actual!, anterior: v.anterior!, inflacionPorcentual: v.inflacion! }); break;
    case 'directo': resultado = { valor: new D(v.variable!).toFixed(), motivo: null }; break;
    case 'suma': resultado = { valor: campos.reduce((total, campo) => total.plus(v[campo]!), new D(0)).toFixed(), motivo: null }; break;
  }
  if (resultado.valor === null) return { ...resultado, semaforo: null };
  return { valor: resultado.valor, ...evaluarSemaforo(resultado.valor, data.regla.semaforo, data.historial) };
}
