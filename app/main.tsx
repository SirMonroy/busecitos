import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import { iniciarActualizaciones } from './estado/actualizar.ts';
import { cargarHorario } from './estado/horario.ts';
import './estado/instalar.ts';
import { iniciarSeguimiento } from './estado/seguimiento.ts';
import './estilo.css';

void cargarHorario();
iniciarActualizaciones();
iniciarSeguimiento();
createRoot(document.getElementById('app')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
