# juegos

## Rosco doble con sobres

1. Abrí `rosco_doble_con_relojes.html`, configurá nombres y tiempo y hacé que
   cada equipo pulse su botón de sorteo. Se asignan dos sobres diferentes del
   1 al 10. Ambos deben sortear antes de empezar.
2. En una pantalla privada, abrí `rosco_anfitrion.html` y seleccioná manualmente
   los sobres de A y B. Verás las preguntas y respuestas en orden del rosco.
   Esta página no sincroniza ni controla los relojes del tablero.
3. **Reiniciar** conserva los sobres y restablece letras y tiempos.
   **Configurar** vuelve al inicio y habilita un nuevo sorteo.

### Preguntas

`rosco_sobres.json` contiene 10 sobres de cultura general con 25 preguntas cada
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
sobres 1 a 10, sin duplicados, con estas letras en orden:
`A B C D E F G H I J L M N Ñ O P Q R S T U V X Y Z`.
Los valores de `tipo` admitidos son `empieza con` y `contiene`; las respuestas
deben cumplir la regla de su letra (las vocales acentuadas se consideran
equivalentes a las no acentuadas y la Ñ se distingue de la N).

En GitHub Pages o con un servidor HTTP, el anfitrión carga el JSON automáticamente.
Si abrís los HTML directamente desde tu computadora, usá el selector de archivo
del anfitrión para cargar `rosco_sobres.json`. No hace falta instalar dependencias.
El JSON y la página del anfitrión no tienen protección de acceso: no compartas
esa pantalla, aunque cualquier persona con acceso al sitio puede abrirlos.

### Validación

Con Node.js instalado, ejecutá `node --test rosco.test.cjs` para comprobar los
sobres, el rechazo de datos inválidos y el sorteo sin repeticiones.