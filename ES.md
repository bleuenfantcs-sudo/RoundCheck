# Cómo revisar una vuelta

Usa una marca para identificar el primer punto de la vuelta. Anota cuántos puntos de base tienes y cuántos promete la instrucción. RoundCheck revisa una vuelta a la vez.

Con Node 22 o 24, instala las dependencias una vez desde esta carpeta.

```sh
npm ci --ignore-scripts --no-audit --no-fund
```

Si tienes 12 puntos y esperas terminar con 18, prueba estas tres instrucciones.

```sh
npm run audit -- 12 18 "4pb 7aum"
npm run audit -- 12 18 "10pb 4aum"
npm run audit -- 12 18 "(pb aum)x6"
```

La primera deja libre el punto 12. La segunda necesita dos puntos extra. En la tercera, cada repetición usa dos puntos de base y forma tres nuevos. Seis repeticiones consumen los 12 puntos y crean 18.

| Código | Qué revisar |
| --- | --- |
| shortfall | Quedan puntos sin tejer. El campo firstUnused indica el primero. |
| overdraw | Una operación cruza la marca. El campo crossing identifica la operación y las posiciones que pide. |
| totals | Se usó toda la base. El total calculado difiere del anunciado. |
| spacing | Los aumentos incumplen la separación solicitada. Pueden ser intencionales. |
| balanced | Se cumplen las condiciones revisadas. La forma final depende del diseño. |

Escribe `pb` para punto bajo, `aum` para dos puntos bajos en una base y `dis` para una disminución que une dos bases en un punto. Usa `3pb` para tres puntos bajos consecutivos. El programa admite repeticiones entre paréntesis. No admite cadenetas, saltos ni cierres.

Añade `--even` si el patrón pide aumentos repartidos. Se mide también el intervalo que cruza la marca. La diferencia entre el tramo más largo y el más corto puede ser de un punto como máximo.

```sh
npm run audit -- 12 15 "(aum 2pb)x3 3pb" --even
npm run audit -- 12 15 "(aum 3pb)x3" --even
```

Para guardar y volver a comprobar el primer caso, indica una carpeta nueva. El archivo case.json incluye la instrucción original. Compártelo solo si tienes permiso para compartir ese patrón.

```sh
npm run audit -- --save ejemplo 12 18 "4pb 7aum"
npm run audit -- --replay ejemplo
```

Los comprobantes de Knolo permiten verificar qué reglas se consultaron. El programa vuelve a hacer las cuentas al abrir el caso. Para conocer los límites y las pruebas, consulta el [README](README.md).
