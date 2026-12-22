import { useTemplateRef, watchPostEffect, type Ref } from 'vue';

export function enfocarFormulario(elemento: HTMLElement | null) {
  if (!elemento) return;

  elemento.focus({ preventScroll: true });
  const reducirMovimiento = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  elemento.scrollIntoView({ block: 'start', behavior: reducirMovimiento ? 'auto' : 'smooth' });
}

export function useAvisosFormulario(error: Ref<string>, mensaje: Ref<string>) {
  const avisoError = useTemplateRef<HTMLElement>('avisoError');
  const avisoExito = useTemplateRef<HTMLElement>('avisoExito');

  watchPostEffect(() => {
    if (error.value) enfocarFormulario(avisoError.value);
    else if (mensaje.value) enfocarFormulario(avisoExito.value);
  });
}
