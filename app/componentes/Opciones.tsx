import './opciones.css';

interface PropiedadesOpciones<T extends string> {
  nombre: string;
  titulo: string;
  opciones: [id: T, texto: string, idioma?: string][];
  valor: T;
  elegir: (valor: T) => void;
  sinTitulo?: boolean; // solo para lectores de pantalla
}

/** Elegir una entre pocas: píldoras unidas, como el menú. */
export function Opciones<T extends string>({ nombre, titulo, opciones, valor, elegir, sinTitulo = false }: PropiedadesOpciones<T>) {
  return (
    <fieldset className="opciones">
      <legend className={sinTitulo ? 'oculto' : undefined}>{titulo}</legend>
      <div className="opciones-fila">
        {opciones.map(([id, texto, idioma]) => (
          <label key={id} className="pulsa" lang={idioma}>
            <input type="radio" name={nombre} className="oculto" checked={id === valor} onChange={() => elegir(id)} />
            {texto}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
