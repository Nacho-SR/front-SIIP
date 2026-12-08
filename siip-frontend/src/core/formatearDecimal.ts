export function formatearDecimal(valor: string | number | null | undefined): string {
  if (valor == null) return '—';
  if (typeof valor === 'number') return Number.isFinite(valor) ? valor.toLocaleString('es-MX') : '—';
  if (!/^-?(?:0|[1-9]\d*)(?:\.\d+)?$/.test(valor)) return '—';
  const [entero, fraccion] = valor.split('.');
  return entero!.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (fraccion === undefined ? '' : '.' + fraccion);
}
