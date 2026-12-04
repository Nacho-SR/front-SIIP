import { Decimal } from 'decimal.js';
import { HttpError } from '../../../shared/http-error.js';
import type { ContextoMetodologia, ReglaMetodologia } from '../../indicadores/schemas/metodologia.schema.js';
import { simularPorcentaje } from '../../indicadores/services/metodologia.service.js';
import { pendientesMetodologia, simularMetodologiaConfigurable } from '../../indicadores/services/metodologia-configurable.service.js';
import { operandosCalculo } from '../../indicadores/schemas/regla-configurable.schema.js';
import { periodoNatural } from '../../indicadores/services/periodos.service.js';
const D = Decimal.clone({ precision: 100 });
export interface Aportacion {
    dependenciaId: string;
    valores: Record<string, string>;
    estado: string;
}
export function plazoReporte(inicio: string, contexto: ContextoMetodologia, hoy: string) {
    const periodo = periodoNatural(inicio, contexto.frecuencia);
    return { ...periodo, capturaAbierta: hoy >= periodo.inicio && hoy <= periodo.fin,
        puedeValidar: hoy > periodo.fin };
}
export function calcularConjunto(regla: ReglaMetodologia, contexto: ContextoMetodologia, reportes: Aportacion[]) {
    const pendientes = pendientesMetodologia(regla, contexto);
    if (pendientes.length)
        throw new HttpError(409, 'METODOLOGIA_NO_OPERABLE', pendientes.join(' '));
    const requeridas = regla.tipo === 'porcentaje_parte_total' ? [regla.numeradorId, regla.denominadorId]
        : Object.values(operandosCalculo(regla.calculo)).map(o => o.origen === 'periodica' ? o.variableId : '');
    if (requeridas.some(id => !contexto.variables.some(v => v.id === id && v.dependenciaId))) {
        throw new HttpError(409, 'METODOLOGIA_INCONSISTENTE', 'La metodología conserva variables sin responsable.');
    }
    const valores = new Map<string, string>();
    for (const reporte of reportes) {
        if (!['enviado', 'aprobado'].includes(reporte.estado))
            continue;
        for (const v of contexto.variables.filter(v => v.dependenciaId === reporte.dependenciaId)) {
            if (reporte.valores[v.id] !== undefined)
                valores.set(v.id, reporte.valores[v.id]!);
        }
    }
    const faltantes = requeridas.filter(id => !valores.has(id));
    if (faltantes.length)
        return { estado: 'incompleto' as const, oficial: false as const, valor: null, semaforo: null,
            motivo: 'Faltan aportaciones completas sin observaciones para validar el conjunto.', variablesFaltantes: faltantes };
    let resultado;
    if (regla.tipo === 'porcentaje_parte_total') {
        const n = new D(valores.get(regla.numeradorId)!), d = new D(valores.get(regla.denominadorId)!);
        if (![n, d].every(x => x.isInteger() && x.gte(0) && x.lte(Number.MAX_SAFE_INTEGER)) || n.gt(d)) {
            throw new HttpError(422, 'CONTEOS_INVALIDOS', 'Los valores del conjunto no cumplen parte/total. Observa la aportación que requiera corrección.');
        }
        resultado = simularPorcentaje({ versionVariables: contexto.versionVariables, regla, numerador: n.toNumber(), denominador: d.toNumber() });
    }
    else {
        const entradas: Record<string, string> = {};
        for (const [campo, o] of Object.entries(operandosCalculo(regla.calculo))) {
            if (o.origen !== 'periodica')
                throw new HttpError(409, 'FUENTE_NO_DISPONIBLE', 'La fuente automática sigue pendiente.');
            entradas[campo] = valores.get(o.variableId)!;
        }
        resultado = simularMetodologiaConfigurable({ versionVariables: contexto.versionVariables, regla, valores: entradas, historial: [] });
    }
    return { estado: 'calculado' as const, oficial: false as const, ...resultado, variablesFaltantes: [] as string[] };
}
