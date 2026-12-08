import { Decimal } from 'decimal.js';
import { HttpError } from '../../../shared/http-error.js';
import type { ContextoMetodologia, ReglaMetodologia } from '../../indicadores/schemas/metodologia.schema.js';
import { simularPorcentaje } from '../../indicadores/services/metodologia.service.js';
import { pendientesMetodologia, simularMetodologiaConfigurable, evaluarSemaforo, idsPeriodicos } from '../../indicadores/services/metodologia-configurable.service.js';
import type { FuentesEvaluacion } from '../schemas/fuentes.schema.js';
import { operandosCalculo } from '../../indicadores/schemas/regla-configurable.schema.js';
import { periodoNatural } from '../../indicadores/services/periodos.service.js';
import {consolidarEntradas,decimalOperativo,type Conciliacion} from './consolidacion.service.js';
const D = Decimal.clone({ precision: 100 });
export interface Aportacion {
    dependenciaId: string;
    valores: Record<string, string>;
    estado: string;
}
export function plazoReporte(inicio: string, contexto: ContextoMetodologia, hoy: string) {
    const periodo = periodoNatural(inicio, contexto.frecuencia);
    return { ...periodo, capturaAbierta: hoy >= periodo.inicio && hoy <= periodo.fin,
        puedeValidar: hoy >= periodo.inicio };
}
export function calcularConjunto(regla: ReglaMetodologia, contexto: ContextoMetodologia, reportes: Aportacion[], fuentes?: FuentesEvaluacion,conciliaciones:Conciliacion[]=[]) {
    const pendientes = pendientesMetodologia(regla, contexto);
    if (pendientes.length)
        throw new HttpError(409, 'METODOLOGIA_NO_OPERABLE', pendientes.join(' '));
    const requeridas = idsPeriodicos(regla);
    const conjunto=consolidarEntradas(contexto,requeridas,reportes,conciliaciones),valores=new Map(Object.entries(conjunto.valores)),faltantes=conjunto.faltantes;
    if (faltantes.length)
        return { estado: 'incompleto' as const, oficial: false as const, valor: null, semaforo: null,
            motivo: 'Faltan aportaciones completas sin observaciones para validar el conjunto.', variablesFaltantes: faltantes };
    if(conjunto.porConciliar.length)return{estado:'incompleto' as const,oficial:false as const,valor:null,semaforo:null,motivo:'Registra los duplicados y su evidencia de conciliación antes de validar.',variablesFaltantes:conjunto.porConciliar};
    const valoresPeriodo={...conjunto.valores};
    let acumulacionIncompleta=false;
    if(contexto.acumulacion!=='No acumulable')for(const id of requeridas){
      const v=contexto.variables.find(v=>v.id===id)!;if(v.modoAcumulacion==='total_acumulado')continue;
      const a=fuentes?.acumulaciones?.find(a=>a.variableId===id);
      if(!a)throw new HttpError(409,'ACUMULACION_NO_CONSERVADA','Faltan las fuentes de acumulación conservadas.');
      if(a.periodos.some(p=>p.valor===null)){valores.delete(id);acumulacionIncompleta=true;continue;}
      valores.set(id,decimalOperativo(a.periodos.reduce((n,p)=>n.plus(p.valor!),new D(valores.get(id)!)).toFixed()));
    }
    if(acumulacionIncompleta)return{estado:'calculado' as const,oficial:false as const,valor:null,semaforo:null,motivo:'HISTORIAL_INSUFICIENTE',variablesFaltantes:[] as string[],valoresPeriodo,valoresEvaluados:Object.fromEntries(valores)};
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
            if (o.origen === 'periodica') entradas[campo] = valores.get(o.variableId)!;
            else {
                const fuente = fuentes?.operandos[campo];
                if (!fuente || fuente.origen !== o.origen) throw new HttpError(409, 'FUENTE_NO_DISPONIBLE', 'Falta la fuente automática conservada para el periodo.');
                if (fuente.valor === null) return { estado: 'calculado' as const, oficial: false as const, valor: null, semaforo: null,
                    motivo: 'HISTORIAL_INSUFICIENTE', variablesFaltantes: [] as string[],valoresPeriodo,valoresEvaluados:Object.fromEntries(valores) };
                entradas[campo] = fuente.valor;
            }
        }
        resultado = simularMetodologiaConfigurable({ versionVariables: contexto.versionVariables, regla, valores: entradas, historial: [] });
        if (resultado.valor !== null) resultado = { valor: resultado.valor, ...evaluarSemaforo(resultado.valor, regla.semaforo, fuentes?.historial.map(h => h.valor) ?? []) };
    }
    return { estado: 'calculado' as const, oficial: false as const, ...resultado, variablesFaltantes: [] as string[],valoresPeriodo,valoresEvaluados:Object.fromEntries(valores) };
}
