import { moduloPorId } from '../registro';

export function Ayuda({ id }: { id: string }) {
  const m = moduloPorId(id);
  if (!m) return <p>Módulo no encontrado.</p>;
  return (
    <div className="ayuda-pagina">
      <nav className="migas">
        <a href="#/">Inicio</a> › <a href={`#/m/${m.id}`}>{m.titulo}</a> › Ayuda
      </nav>
      <h1>Ayuda: {m.titulo}</h1>
      <p>{m.resumen}</p>
      <p>
        La traza de cálculo de cada resultado muestra todas las fórmulas usadas, con los valores sustituidos y
        el numeral de la norma o la referencia bibliográfica.
      </p>
      <h2>Referencias</h2>
      <ul>
        {m.referencias.map((r) => (
          <li key={r}>{r}</li>
        ))}
      </ul>
    </div>
  );
}
