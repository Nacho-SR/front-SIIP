
import {
  ref,
  watch,
  type Ref
} from 'vue';

import axios from 'axios';

import api from '../../../core/api';

export type ColorSemaforo =
  | 'verde'
  | 'amarillo'
  | 'rojo';

export interface ResultadoTiempoReal {
  indicadorId: string;
  periodoInicio: string;
  metodologiaId: string;
  metodologiaVersion: number;
  valor: string | null;
  semaforo: ColorSemaforo | null;
  motivo: 'DENOMINADOR_CERO' | null;
  provisional: true;
}

type ValorCaptura = number | '';

export function useSemaforoTiempoReal(
  indicadorId: Ref<string>,
  periodoInicio: Ref<string>,
  numerador: Ref<ValorCaptura>,
  denominador: Ref<ValorCaptura>
) {
  const resultado =
    ref<ResultadoTiempoReal | null>(null);

  const calculando = ref(false);
  const error = ref('');

  watch(
    [
      indicadorId,
      periodoInicio,
      numerador,
      denominador
    ],

    (
      [id, periodo, parte, total],
      _anterior,
      onCleanup
    ) => {
      resultado.value = null;
      error.value = '';
      calculando.value = false;

      if (
        !id ||
        !periodo ||
        parte === '' ||
        total === ''
      ) {
        return;
      }

      if (
        !Number.isSafeInteger(parte) ||
        !Number.isSafeInteger(total) ||
        parte < 0 ||
        total < 0 ||
        parte > total
      ) {
        error.value =
          'Ingresa conteos enteros no negativos. La parte no puede superar al total.';

        return;
      }

      const controller = new AbortController();
      let activo = true;

      calculando.value = true;

      const timer = setTimeout(async () => {
        try {
          const { data } =
            await api.post<ResultadoTiempoReal>(
              `/indicadores/${encodeURIComponent(id)}/semaforo/calcular`,
              {
                periodoInicio: periodo,
                numerador: parte,
                denominador: total
              },
              {
                signal: controller.signal
              }
            );

          if (activo) {
            resultado.value = data;
          }

        } catch (cause) {
          if (!activo) return;

          if (
            axios.isAxiosError(cause) &&
            cause.code === 'ERR_CANCELED'
          ) {
            return;
          }

          error.value =
            axios.isAxiosError(cause)
              ? (
                  cause.response?.data?.detail ??
                  'No se pudo calcular el semáforo.'
                )
              : 'Ocurrió un error de cálculo.';

        } finally {
          if (activo) {
            calculando.value = false;
          }
        }
      }, 350);

      onCleanup(() => {
        activo = false;
        clearTimeout(timer);
        controller.abort();
      });
    },
    {
      immediate: true
    }
  );

  return {
    resultado,
    calculando,
    error
  };
}
