export const TEXTO_ADVERTENCIA =
  'Esta aplicación es una herramienta de apoyo. Los resultados deben ser revisados por un ingeniero con matrícula profesional vigente, quien es el responsable del diseño.';

export function Advertencia({ compacta = false }: { compacta?: boolean }) {
  return (
    <div className={compacta ? 'advertencia compacta' : 'advertencia'} role="note">
      <strong>Advertencia legal.</strong> {TEXTO_ADVERTENCIA}
    </div>
  );
}
