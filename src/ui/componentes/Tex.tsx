import katex from 'katex';
import { useMemo } from 'react';

export function Tex({ children, bloque = false }: { children: string; bloque?: boolean }) {
  const html = useMemo(
    () => katex.renderToString(children, { throwOnError: false, displayMode: bloque, strict: 'ignore' }),
    [children, bloque],
  );
  return <span className={bloque ? 'tex tex-bloque' : 'tex'} dangerouslySetInnerHTML={{ __html: html }} />;
}
