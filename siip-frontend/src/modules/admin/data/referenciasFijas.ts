import axios from 'axios';

export interface ValorReferencia {
  id: string;
  version: number;
  valor: string;
  fuente: string;
  vigenteDesde: string;
  autorizadoPor: string;
  autorizadoEn: string;
}

export interface ReferenciaFija {
  id: string;
  clave: string;
  nombre: string;
  unidadMedida: string;
  ultimaVersion: ValorReferencia;
}

export interface HistorialReferenciaFija extends ReferenciaFija {
  valores: ValorReferencia[];
}

export const endpointReferenciasFijas = '/administracion/variables-fijas';

export function errorReferenciaFija(error: unknown) {
  if (axios.isAxiosError(error)) return error.response?.data?.detail || 'No se pudo conectar con el servidor.';
  return error instanceof Error ? error.message : 'No se pudo completar la solicitud.';
}
