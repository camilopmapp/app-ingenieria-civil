/**
 * Panel para guardar el cálculo actual como medición de campo: posición GPS, fotos y nota.
 * Todo se guarda en IndexedDB del dispositivo; funciona sin internet.
 */
import { useEffect, useRef, useState } from 'react';
import { crearMedicion, enlaceMapa, verificacionesATexto, type Posicion } from '../../engine/campo/registro';
import type { Verificacion } from '../../engine/traza';
import { formatear } from '../../engine/units';
import { guardarMedicion } from '../almacen';
import { usePreferencias } from '../contexto';
import type { ModuloDef } from '../tipos';

const LADO_MAX_FOTO = 1280;

/** Reduce la foto a 1280 px en el lado mayor y la codifica en JPEG (≈150–300 kB). */
export async function comprimirFoto(archivo: File): Promise<string> {
  const url = URL.createObjectURL(archivo);
  try {
    const img = await new Promise<HTMLImageElement>((ok, mal) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = () => mal(new Error('No se pudo leer la imagen.'));
      i.src = url;
    });
    const k = Math.min(1, LADO_MAX_FOTO / Math.max(img.naturalWidth, img.naturalHeight));
    const lienzo = document.createElement('canvas');
    lienzo.width = Math.round(img.naturalWidth * k);
    lienzo.height = Math.round(img.naturalHeight * k);
    lienzo.getContext('2d')?.drawImage(img, 0, 0, lienzo.width, lienzo.height);
    return lienzo.toDataURL('image/jpeg', 0.72);
  } finally {
    URL.revokeObjectURL(url);
  }
}

type EstadoGPS =
  { tipo: 'inactivo' } | { tipo: 'buscando' } | { tipo: 'ok'; p: Posicion } | { tipo: 'error'; msg: string };

export function RegistroCampo({
  def,
  titulo,
  entradas,
  datos,
  resultados,
  verificaciones,
  cerrar,
}: {
  def: ModuloDef;
  titulo: string;
  entradas: unknown;
  datos: [string, string][];
  resultados: [string, string][];
  verificaciones: Verificacion[];
  cerrar: (mensaje?: string) => void;
}) {
  const { proyecto } = usePreferencias();
  const [gps, setGps] = useState<EstadoGPS>({ tipo: 'inactivo' });
  const [fotos, setFotos] = useState<string[]>([]);
  const [nota, setNota] = useState('');
  const [nombre, setNombre] = useState(titulo);
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);
  const inputFoto = useRef<HTMLInputElement>(null);

  const ubicar = () => {
    if (!('geolocation' in navigator)) {
      setGps({ tipo: 'error', msg: 'Este dispositivo no ofrece ubicación.' });
      return;
    }
    setGps({ tipo: 'buscando' });
    navigator.geolocation.getCurrentPosition(
      (pos) =>
        setGps({
          tipo: 'ok',
          p: {
            lat: pos.coords.latitude,
            lon: pos.coords.longitude,
            precision: pos.coords.accuracy,
            altitud: pos.coords.altitude ?? undefined,
          },
        }),
      (e) =>
        setGps({
          tipo: 'error',
          msg:
            e.code === e.PERMISSION_DENIED
              ? 'Permiso de ubicación negado. Actívelo en el navegador para guardar coordenadas.'
              : 'No se obtuvo la ubicación. Intente de nuevo a cielo abierto.',
        }),
      { enableHighAccuracy: true, timeout: 30000, maximumAge: 10000 },
    );
  };

  // Pide la ubicación al abrir: en campo es lo primero que se necesita.
  useEffect(ubicar, []);

  const agregarFotos = async (archivos: FileList | null) => {
    if (!archivos) return;
    try {
      const nuevas = await Promise.all([...archivos].map(comprimirFoto));
      setFotos((f) => [...f, ...nuevas]);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const guardar = async () => {
    setGuardando(true);
    try {
      const m = crearMedicion({
        moduloId: def.id,
        moduloTitulo: def.titulo,
        titulo: nombre,
        proyectoId: proyecto?.id,
        proyectoNombre: proyecto?.nombre,
        posicion: gps.tipo === 'ok' ? gps.p : undefined,
        nota,
        fotos,
        entradas: structuredClone(entradas),
        datos,
        resultados,
        verificaciones: verificacionesATexto(verificaciones, (x) => formatear(x)),
      });
      await guardarMedicion(m);
      cerrar(`Medición guardada en el registro de campo${m.posicion ? ' con coordenadas' : ''}.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setGuardando(false);
    }
  };

  return (
    <div className="registro-campo" role="dialog" aria-label="Registrar medición de campo">
      <h3>Registrar medición</h3>
      <label className="campo-texto">
        <span>Nombre o sitio</span>
        <input
          value={nombre}
          onChange={(e) => setNombre(e.target.value)}
          placeholder="p. ej. Quebrada Pubús, punto 2"
        />
      </label>
      <div className="fila-gps">
        {gps.tipo === 'buscando' ? <span>📡 Buscando ubicación…</span> : null}
        {gps.tipo === 'ok' ? (
          <span>
            📍 {gps.p.lat.toFixed(6)}, {gps.p.lon.toFixed(6)}
            {gps.p.precision !== undefined ? ` (±${Math.round(gps.p.precision)} m)` : ''} ·{' '}
            <a href={enlaceMapa(gps.p)} target="_blank" rel="noreferrer">
              ver en mapa
            </a>
          </span>
        ) : null}
        {gps.tipo === 'error' ? <span className="error">{gps.msg}</span> : null}
        <button
          type="button"
          className="boton secundario"
          onClick={ubicar}
          disabled={gps.tipo === 'buscando'}
        >
          {gps.tipo === 'ok' ? 'Actualizar ubicación' : 'Obtener ubicación'}
        </button>
      </div>
      <div className="fila-fotos">
        <input
          ref={inputFoto}
          type="file"
          accept="image/*"
          capture="environment"
          multiple
          hidden
          onChange={(e) => {
            void agregarFotos(e.target.files);
            e.target.value = '';
          }}
        />
        <button type="button" className="boton secundario" onClick={() => inputFoto.current?.click()}>
          📷 Tomar foto
        </button>
        {fotos.map((f, i) => (
          <span key={i} className="miniatura">
            <img src={f} alt={`Foto ${i + 1}`} />
            <button
              type="button"
              aria-label={`Quitar foto ${i + 1}`}
              onClick={() => setFotos((fs) => fs.filter((_, j) => j !== i))}
            >
              ×
            </button>
          </span>
        ))}
      </div>
      <label className="campo-texto">
        <span>Nota</span>
        <textarea
          rows={3}
          value={nota}
          onChange={(e) => setNota(e.target.value)}
          placeholder="Condiciones del sitio, observaciones, responsable…"
        />
      </label>
      {error ? <p className="error">{error}</p> : null}
      <div className="acciones-registro">
        <button type="button" className="boton" onClick={() => void guardar()} disabled={guardando}>
          Guardar medición
        </button>
        <button type="button" className="boton secundario" onClick={() => cerrar()}>
          Cancelar
        </button>
      </div>
      <p className="aviso">
        Se guarda solo en este dispositivo. Exporte el registro a Excel desde «Registro» para respaldarlo.
      </p>
    </div>
  );
}
