import { onMounted, onUnmounted, ref, watch } from 'vue';
import axios from 'axios';
import api from '../../../core/api';
import { useAuthStore } from '../../../store/auth.store';
import type { FichaConsulta } from '../../consulta/data/consulta.types';
export function useCatalogoEstadisticas() {
    const auth = useAuthStore(), catalogo = ref<FichaConsulta[]>([]), cargando = ref(true), error = ref('');
    const identidad = () => `${auth.user?.id}:${auth.user?.rol}:${auth.user?.dependencia_id}`;
    let solicitud = 0, controller: AbortController | undefined;
    async function cargarEstadisticas() {
        const actual = ++solicitud, sesion = identidad();
        controller?.abort();
        controller = new AbortController();
        catalogo.value = [];
        error.value = '';
        cargando.value = !!auth.user;
        if (!auth.user)
            return;
        try {
            const { data } = await api.get<{
                indicadores: FichaConsulta[];
            }>('/consulta/indicadores', { signal: controller.signal });
            if (actual !== solicitud || sesion !== identidad())
                return;
            if (!Array.isArray(data.indicadores))
                throw new Error('El servidor devolvió un catálogo inválido.');
            catalogo.value = data.indicadores;
        }
        catch (e) {
            if (actual === solicitud && sesion === identidad() && !axios.isCancel(e))
                error.value =
                    axios.isAxiosError(e) ? e.response?.data?.detail ?? 'No se pudo cargar el catálogo.' : 'El catálogo no es válido.';
        }
        finally {
            if (actual === solicitud)
                cargando.value = false;
        }
    }
    const alVolver = () => { if (document.visibilityState === 'visible')
        void cargarEstadisticas(); };
    watch(identidad, () => void cargarEstadisticas(), { flush: 'sync' });
    onMounted(() => { void cargarEstadisticas(); window.addEventListener('focus', alVolver); document.addEventListener('visibilitychange', alVolver); });
    onUnmounted(() => { ++solicitud; controller?.abort(); window.removeEventListener('focus', alVolver); document.removeEventListener('visibilitychange', alVolver); });
    return { catalogo, cargando, error, cargarEstadisticas };
}
