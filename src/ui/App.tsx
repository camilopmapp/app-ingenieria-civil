import { ProveedorPreferencias, usePreferencias } from './contexto';
import { Acerca } from './paginas/Acerca';
import { Ayuda } from './paginas/Ayuda';
import { Campo } from './paginas/Campo';
import { Inicio } from './paginas/Inicio';
import { ModuloPagina } from './paginas/ModuloPagina';
import { Proyectos } from './paginas/Proyectos';
import { useRuta } from './rutas';

function Encabezado() {
  const { tema, setTema, sistema, setSistema, proyecto, modoCampo, setModoCampo } = usePreferencias();
  return (
    <header className="encabezado no-imprimir">
      <a href="#/" className="marca">
        <img src={`${import.meta.env.BASE_URL}icon.svg`} alt="" width={28} height={28} />
        <span>Cálculo IC</span>
      </a>
      <nav>
        <button
          type="button"
          className={modoCampo ? 'boton-icono campo-activo' : 'boton-icono'}
          onClick={() => setModoCampo(!modoCampo)}
          aria-pressed={modoCampo}
          title="Modo campo: botones grandes y resultado clave primero"
        >
          {modoCampo ? '⛰ Campo' : '⛰'}
        </button>
        <a href="#/campo" title="Registro de mediciones de campo">
          Registro
        </a>
        <a href="#/proyectos" title="Proyectos">
          {proyecto ? `📁 ${proyecto.nombre}` : 'Proyectos'}
        </a>
        <select
          aria-label="Sistema de unidades"
          value={sistema}
          onChange={(e) => setSistema(e.target.value as 'si' | 'tecnico')}
        >
          <option value="si">kN · m · MPa</option>
          <option value="tecnico">tf · m · kgf/cm²</option>
        </select>
        <button
          type="button"
          className="boton-icono"
          onClick={() => setTema(tema === 'claro' ? 'oscuro' : 'claro')}
          aria-label={tema === 'claro' ? 'Activar modo oscuro' : 'Activar modo claro'}
        >
          {tema === 'claro' ? '☾' : '☀'}
        </button>
        <a href="#/acerca">Acerca de</a>
      </nav>
    </header>
  );
}

function Contenido() {
  const { partes, query } = useRuta();
  const [p0, p1] = partes;
  if (p0 === 'm' && p1)
    return <ModuloPagina key={p1} id={p1} calcId={query.get('calc')} medId={query.get('med')} />;
  if (p0 === 'proyectos') return <Proyectos />;
  if (p0 === 'campo') return <Campo />;
  if (p0 === 'acerca') return <Acerca />;
  if (p0 === 'ayuda' && p1) return <Ayuda id={p1} />;
  return <Inicio />;
}

export function App() {
  return (
    <ProveedorPreferencias>
      <Encabezado />
      <main className="principal">
        <Contenido />
      </main>
    </ProveedorPreferencias>
  );
}
