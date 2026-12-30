# juegos

## Rosco doble con sobres

1. Abrí `rosco_doble_con_relojes.html`, configurá nombres y tiempo y hacé que
   cada equipo pulse su botón de sorteo. Se asignan dos sobres diferentes del
   1 al 20. Ambos deben sortear antes de empezar.
2. Con **Abrir pantalla privada del anfitrión**, abrí la ventana en el mismo
   navegador y mantenela fuera de la vista de los participantes. Al tocar un
   reloj, muestra la pregunta y la respuesta correspondientes al equipo y la
   letra actual. Los botones **Correcta**, **Pasapalabra** e **Incorrecta**
   registran la respuesta en el tablero con las mismas reglas de los relojes.
   Los dos relojes también aparecen en esa ventana: tocalos para activar,
   pausar o cambiar de equipo sin volver al tablero.
   Usá **Anterior** y **Siguiente** para cambiar la letra del equipo mostrado,
   incluso con el reloj en pausa; se saltean las letras ya respondidas.
   Si el navegador bloquea la ventana, permití las ventanas emergentes.
   En el tablero, las flechas de cada rosco permiten cambiar la letra actual.
3. **Reiniciar**, disponible también en la pantalla del anfitrión, pide
   confirmación, conserva los sobres y restablece letras y tiempos.
   **Configurar** vuelve al inicio y habilita un nuevo sorteo.

También podés abrir `rosco_anfitrion.html` por separado para consultar los
sobres manualmente; en ese caso no estará conectado al tablero. La pantalla
sincronizada solo funciona en el mismo navegador y dispositivo que el tablero.

### Preguntas

`rosco_sobres.json` contiene 20 sobres de cultura general con 25 preguntas cada
uno. Podés editar el contenido manteniendo esta estructura:

```json
{
  "sobres": [
    {
      "numero": 1,
      "preguntas": [
        {
          "letra": "A",
          "tipo": "empieza con",
          "pregunta": "Insecto que produce miel.",
          "respuesta": "Abeja"
        }
      ]
    }
  ]
}
```

El ejemplo muestra solo una pregunta: el archivo completo debe incluir los
sobres 1 a 20, sin duplicados, con estas letras en orden:
`A B C D E F G H I J L M N Ñ O P Q R S T U V X Y Z`.
Los valores de `tipo` admitidos son `empieza con` y `contiene`; las respuestas
deben cumplir la regla de su letra (las vocales acentuadas se consideran
equivalentes a las no acentuadas y la Ñ se distingue de la N).

En GitHub Pages o con un servidor HTTP, el anfitrión carga el JSON automáticamente.
Si abrís los HTML directamente desde tu computadora, pegá un JSON completo o
usá el selector de archivo para cargar `rosco_sobres.json`. No hace falta instalar dependencias.
La sección **Crear preguntas nuevas con una IA** de esa pantalla incluye un
prompt y las instrucciones para pegar o cargar un JSON alternativo. Al
cargarlo se reemplazan los sobres de la pantalla, no se agregan; el archivo
original no se modifica y el alternativo debe cargarse otra vez al recargar.
Si el texto pegado no es válido, se conservan los sobres que estaban cargados.
Los JSON anteriores de 10 sobres deben ampliarse a 20 para poder cargarse.
El JSON y la página del anfitrión no tienen protección de acceso: no compartas
esa pantalla, aunque cualquier persona con acceso al sitio puede abrirlos.

### Validación

Con Node.js instalado, ejecutá `node --test rosco.test.cjs` para comprobar los
sobres, el sorteo y la sincronización de respuestas del anfitrión.