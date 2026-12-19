import { Advertencia } from '../componentes/Advertencia';

export function Acerca() {
  return (
    <div className="acerca">
      <h1>Acerca de</h1>
      <p>
        Aplicación web de cálculo para ingeniería civil con normativa colombiana: NSR-10 (con los decretos
        modificatorios), RAS (Res. 0330 de 2017 y 0799 de 2021), manuales del INVÍAS y CCP-14. Funciona sin
        conexión una vez cargada y guarda los proyectos en el navegador.
      </p>
      <Advertencia />
      <h2>Criterios</h2>
      <ul>
        <li>
          Los valores normativos (tablas, coeficientes, factores) se transcriben de los documentos oficiales y
          cada uno lleva su numeral.
        </li>
        <li>
          Cada resultado muestra la traza completa del cálculo y las verificaciones con su límite. Un
          incumplimiento siempre se muestra en rojo.
        </li>
        <li>
          La NSR-10 está en proceso de actualización; los datos normativos están separados del motor para
          poder incorporar la nueva versión.
        </li>
      </ul>
      <p className="ayuda">Versión {__APP_VERSION__}</p>
    </div>
  );
}
