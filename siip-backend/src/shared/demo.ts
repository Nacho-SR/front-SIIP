import type { Env } from '../env.js';

export function configurarDemo(activa: boolean, env: Pick<Env, 'NODE_ENV' | 'HOST' | 'DATABASE_URL'>) {
  if (!activa) return undefined;
  const db = new URL(env.DATABASE_URL);
  if (env.NODE_ENV !== 'development' || !['localhost', '127.0.0.1', '::1'].includes(env.HOST)
    || !['localhost', '127.0.0.1', '[::1]'].includes(db.hostname)
    || (db.port && db.port !== '5432') || db.pathname !== '/SIIP') {
    throw new Error('La demostración requiere development, escucha local y SIIP local en localhost:5432.');
  }
  // shortcut: fecha fija para el lote QA8DIC26; retirar este arranque al terminar las demostraciones.
  return '2028-01-15';
}

export const esFichaDemo = (clave: string) => /^SIIP\.99\.F99\.\d{3}$/.test(clave);
