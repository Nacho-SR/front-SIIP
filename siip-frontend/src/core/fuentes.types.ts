export interface FuentesLectura {
  referencias: { campo: string; clave: string; valor: string; unidadMedida: string; fuente: string; vigenteDesde: string; version: number }[];
  antecedentes: { campo: string; variable: string; periodoInicio: string; valor: string | null; reservado: boolean; antecedenteId?: string; versionAntecedente?: number; fuente?: string }[];
  historial: { resultadoId: string | null; periodoInicio: string; valor: string; antecedenteId?: string; versionAntecedente?: number; fuente?: string }[];
  acumulaciones?:{variableId:string;variable:string;periodos:{periodoInicio:string;valor:string|null;resultadoId:string|null;antecedenteId?:string;versionAntecedente?:number;fuente?:string}[]}[];
}
