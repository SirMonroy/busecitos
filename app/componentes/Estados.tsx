import { Component, type ReactNode } from 'react';

/** Mientras carga el horario: huecos con la forma de la pantalla. */
export function Espera({ texto }: { texto: string }) {
  return (
    <main className="pantalla espera">
      <p role="status" className="oculto">{texto}</p>
      <div className="espera-hueco espera-buscador" />
      <div className="espera-hueco espera-cartel" />
      <div className="espera-hueco" />
      <div className="espera-hueco" />
    </main>
  );
}

/** Algo ha fallado: qué ha pasado y qué se puede hacer. */
export function Fallo({ titulo, texto, boton, alPulsar }: { titulo: string; texto: string; boton: string; alPulsar: () => void }) {
  return (
    <main className="pantalla fallo">
      <div role="alert">
        <h1>{titulo}</h1>
      </div>
      <p>{texto}</p>
      <button type="button" className="pildora pildora-llena pulsa" onClick={alPulsar}>
        {boton}
      </button>
    </main>
  );
}

interface PropiedadesProtegida {
  donde: string; // la dirección: al cambiar, se vuelve a intentar
  siFalla: ReactNode;
  siempre: ReactNode; // lo que sigue en su sitio aunque falle el resto: el menú
  children: ReactNode;
}

/**
 * Si una pantalla se rompe al dibujarse, React la quita y deja la página en blanco. Esto lo evita: enseña un aviso
 * y mantiene el menú, para poder ir a otra pestaña. React solo permite hacerlo con una clase.
 */
export class Protegida extends Component<PropiedadesProtegida, { rota: boolean }> {
  override state = { rota: false };

  static getDerivedStateFromError() {
    return { rota: true };
  }

  override componentDidUpdate(antes: PropiedadesProtegida) {
    if (this.state.rota && antes.donde !== this.props.donde) this.setState({ rota: false });
  }

  override render() {
    return (
      <>
        {this.state.rota ? this.props.siFalla : this.props.children}
        {this.props.siempre}
      </>
    );
  }
}
