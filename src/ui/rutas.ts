import { useEffect, useState } from 'react';

export interface Ruta {
  partes: string[];
  query: URLSearchParams;
}

function leer(): Ruta {
  const h = window.location.hash.replace(/^#\/?/, '');
  const [camino, q = ''] = h.split('?');
  return { partes: camino.split('/').filter(Boolean).map(decodeURIComponent), query: new URLSearchParams(q) };
}

export function useRuta(): Ruta {
  const [ruta, setRuta] = useState(leer);
  useEffect(() => {
    const f = () => {
      setRuta(leer());
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', f);
    return () => window.removeEventListener('hashchange', f);
  }, []);
  return ruta;
}

export const ir = (destino: string): void => {
  window.location.hash = destino;
};
