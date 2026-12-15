# Control de Clases

Aplicación web *mobile-first* (instalable como PWA) para llevar el control de pagos, horas impartidas y saldo de alumnos o grupos de clases particulares.

## Qué incluye
- **Datos precargados**: los 18 movimientos reales de **Diego y Enrique** importados desde `Contabilidad Clases Diego y Enrique.xlsx` (`12 €/h`, cerrando a `2026-12-11` en `Debe 24 €`).
- **Lógica exacta del Excel**:
  - Cada `Clase` descuenta `Horas × Tarifa`.
  - Cada `Pago` cubre deuda pendiente primero y el resto queda como saldo a favor (`Pagado`).
  - `Quedan = Balance / Tarifa` cuando está en `Pagado`, y `0` cuando está en `Debe`.
- **Formulario rápido móvil**: registro de `Clase` o `Pago` con fecha de hoy por defecto, botones rápidos de horas/importes y vista previa del saldo resultante antes de guardar.
- **Varios alumnos / grupos**: crea tantos alumnos o grupos como necesites con su propia tarifa por hora.
- **Vista Tarjetas y Tabla Excel**: alterna en el historial entre tarjetas táctiles o la tabla completa con columnas `Día | Tipo | Pago | Horas | Balance | Situación | Quedan`, además de exportación a `.csv` y copia `.json`.

## Probar en local ahora mismo
Como no requiere compilación ni Node.js, puedes arrancarla con Python desde esta carpeta:

```bash
python -m http.server 8080
```

Y abrir `http://localhost:8080`.

## Subirla gratis a internet con persistencia en la nube (Supabase + Vercel/GitHub Pages)

1. **Base de datos gratuita en Supabase**:
   - Crea un proyecto gratuito en [supabase.com](https://supabase.com).
   - Entra en **SQL Editor** y ejecuta el archivo [`supabase/schema.sql`](supabase/schema.sql).
   - En **Project Settings → API**, copia tu **Project URL** y tu **anon public key**.
2. **Alojamiento gratuito**:
   - Sube esta carpeta a un repositorio de GitHub y actívalo en **GitHub Pages**, **Cloudflare Pages** o **Vercel** (sin comando de build, directorio raíz `.`).
3. **Conectar y subir tus datos iniciales**:
   - Abre la web desde tu móvil, pulsa el botón **Local** arriba a la derecha, pega la URL y la `anon key`, crea tu usuario y pulsa **Subir datos locales a nube**.
   - Añádela a la pantalla de inicio del móvil (*Instalar aplicación* / *Añadir a pantalla de inicio*).
