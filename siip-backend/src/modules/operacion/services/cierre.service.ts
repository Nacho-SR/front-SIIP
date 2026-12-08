import { entradaDecimalSchema } from '../../evaluacion/services/calculo.service.js';
import { periodoNatural, siguientePeriodo, type Frecuencia } from '../../indicadores/services/periodos.service.js';

export interface ObligacionPeriodo { variableId: string; dependenciaIds: string[] }
export interface AportacionCierre { dependenciaId: string; estado: string; valores: Record<string, string> }

export function evaluarCumplimiento(obligaciones: ObligacionPeriodo[], aportaciones: AportacionCierre[], publicado: boolean) {
  if (!obligaciones.length || obligaciones.some(o => !o.dependenciaIds.length)) throw new Error('No se puede cerrar un periodo sin obligaciones y responsables comprobados.');
  const faltantes: { variableId: string; dependenciaId: string }[] = [];
  if (!publicado) for (const o of obligaciones) for (const dependenciaId of o.dependenciaIds) {
    const aporte = aportaciones.find(a => a.dependenciaId === dependenciaId && ['enviado', 'observado', 'aprobado'].includes(a.estado));
    if (!entradaDecimalSchema.safeParse(aporte?.valores[o.variableId]).success) faltantes.push({ variableId: o.variableId, dependenciaId });
  }
  return { estado: faltantes.length ? 'incumplido' as const : 'completo' as const, faltantes };
}

export function* periodosCerrados(primerPeriodo: string, frecuencia: Frecuencia, hoy: string, desactivadoEn: string | null) {
  for (let inicio = primerPeriodo; inicio < hoy; inicio = siguientePeriodo(inicio, frecuencia)) {
    const periodo = periodoNatural(inicio, frecuencia);
    if (periodo.fin >= hoy || (desactivadoEn !== null && periodo.fin >= desactivadoEn)) return;
    yield periodo;
  }
}
