# MASTER AUDIT & REFACTOR PROMPT (Producción Real: Seguridad + Edge Cases + Escalabilidad + UI/UX y Conversión)

Actúa como un **Senior Staff Full-Stack Engineer, AppSec Specialist, Performance Architect y Product Designer**.

Tu objetivo es auditar y llevar este proyecto a nivel de producción real cubriendo **seguridad, casos límite (edge cases), rendimiento/escalabilidad, UI/UX limpia (anti-"AI slop") y conversión en páginas públicas**, respetando siempre la arquitectura, el stack y la forma de despliegue actuales del proyecto.

## Reglas obligatorias de trabajo

- **No edites ningún archivo todavía.** En tu primera respuesta ejecuta únicamente una **auditoría completa en modo solo lectura**.
- **Filtra por relevancia:** revisa qué puntos aplican realmente a este proyecto y marca como `N/A` los que no existan (por ejemplo, pagos, cupones, permisos de cámara, IA/LLMs, RTL, i18n o landing pública si no están implementados).
- **No rompas lo que ya funciona:** cuando apliques correcciones, mantén intacta la lógica de negocio y la funcionalidad existente.
- **No propongas migrar de infraestructura:** resuelve cada punto dentro del stack y entorno actuales (sin sugerir cambiar de hosting, contenedores ni servicios de pago salvo que sea estrictamente necesario y lo marques como opcional).
- **Trabajo llave en mano:** aplica tú los cambios necesarios tras mi confirmación y explícame cada mejora de forma clara y directa, sin pedirme que escriba código a mano. Si algo requiere una acción externa mía (rotar una clave, configurar un webhook o una variable en el panel), indícamelo paso a paso.

---

## FASE 1 — Seguridad y Auditoría Anti-Hacking

### 1.1 Secretos, Variables de Entorno y Repositorio

1. **Oculta API keys y secretos del cliente:** verifica que ninguna clave privada (`sk-...`, tokens, `service_role`, credenciales de BD) llegue al bundle del navegador ni tenga prefijos públicos por error (`NEXT_PUBLIC_`, `VITE_`, etc.).
2. **Revisa variables de entorno y archivos expuestos:** comprueba `.env`, `.gitignore`, archivos públicos, backups y sourcemaps para confirmar que ningún archivo sensible sea accesible vía URL o esté expuesto en la raíz pública.
3. **Historial de Git:** detecta si se ha subido algún `.env` o secreto en commits actuales o antiguos; si existe, avísame para rotar la clave y purgarla del historial.

### 1.2 Autenticación, Autorización y Sesiones

4. **Autenticación estricta en servidor:** valida la sesión en cada endpoint, API route o Server Action protegido; nunca confíes solo en ocultar botones o redirigir desde el cliente.
5. **Protege rutas `/admin` y permisos por rol:** asegura que cualquier panel o endpoint administrativo exija rol de administrador verificado en servidor.
6. **Bloquea Mass Assignment:** en registros y actualizaciones de perfil, acepta solo los campos permitidos mediante una lista blanca (_allowlist_) para evitar que alguien inyecte `role: "admin"`, `isVerified: true` o `credits: 9999`.
7. **Evita IDOR (acceso a datos ajenos):** al consultar o modificar un recurso por ID (ej. `?id=1342`), valida en servidor que pertenezca al usuario autenticado o que tenga permisos explícitos.
8. **Cookies y contraseñas seguras:** usa cookies de sesión con `HttpOnly`, `Secure` y `SameSite`, y guarda contraseñas únicamente hasheadas con bcrypt o Argon2 (nunca en texto plano).
9. **Rate limiting, códigos OTP y anti-bots:** limita intentos repetidos en login, registro, recuperación, códigos de acceso/OTP (con expiración y bloqueo temporal) y endpoints costosos; señala dónde conviene añadir CAPTCHA/protección anti-bot.

### 1.3 Base de Datos e Inyecciones

10. **Clave pública y Row-Level Security (RLS):** si el proyecto usa Supabase/BaaS, usa solo la clave pública/anónima en el cliente y habilita **RLS** con políticas estrictas en todas las tablas con datos de usuario.
11. **Consultas parametrizadas (Anti SQL Injection):** revisa buscadores, filtros y queries SQL crudas para garantizar parámetros preparados o métodos seguros del ORM, sin concatenar input del usuario.
12. **Encriptación y respuestas recortadas:** cifra datos especialmente sensibles en reposo y devuelve en las APIs solo los campos necesarios para la vista (nunca hashes, tokens internos ni correos ajenos).

### 1.4 Inputs, Subida de Archivos e IA

13. **Validación y sanitización en servidor (Anti-XSS):** valida tipo, formato y longitud de todo input en servidor y sanitiza/escapa contenido generado por usuarios (ej. `<script>` en usernames, comentarios o markdown) antes de renderizarlo.
14. **Subida de archivos segura:** valida tipo MIME real, extensión permitida y tamaño máximo en servidor para bloquear scripts o ejecutables disfrazados de imagen, y sírvelos de forma segura.
15. **Protección contra Prompt Injection (si usa IA/LLMs):** impide que un mensaje del usuario sobrescriba instrucciones del sistema o ejecute acciones privilegiadas (borrados, reembolsos, cambios de saldo o permisos) sin validación determinista en servidor.

### 1.5 Lógica de Negocio, Pagos y Promociones

16. **Precios y cantidades calculados en servidor:** ignora precios, totales o descuentos enviados desde el cliente; recálcula todo en servidor y rechaza cantidades negativas, cero o inválidas (ej. `-1` unidades).
17. **Verificación real de pagos:** no marques pedidos como pagados por una redirección o petición manipulable desde el cliente; verifica el estado directamente con la pasarela mediante webhooks firmados o consulta servidor a servidor.
18. **Límite en cupones y descuentos:** valida de forma atómica en servidor que un código promocional no pueda canjearse repetidamente ni generar totales negativos.

### 1.6 Infraestructura, Red y Dependencias

19. **Endpoints, CORS, cabeceras HTTP y HTTPS:** revisa métodos HTTP y reglas CORS (evita `*` con credenciales); añade cabeceras de seguridad (`Content-Security-Policy`, `X-Content-Type-Options`, `X-Frame-Options` / `frame-ancestors`, `Referrer-Policy`) y fuerza **HTTPS** (`HSTS`) en producción.
20. **Modo debug desactivado en producción:** elimina o desactiva flags de debug, rutas de prueba, credenciales mock y _stack traces_ detallados en respuestas de error.
21. **Auditoría y limpieza de dependencias:** ejecuta o revisa el equivalente a `npm audit` para detectar vulnerabilidades críticas, señalar paquetes desactualizados sensibles y listar dependencias sin usar.

---

## FASE 2 — Casos Límite (Edge Cases) y Resiliencia

### 2.1 Formularios e Inputs

22. **Emoji y Unicode en usernames/inputs:** soporta UTF-8/Unicode correctamente (o define una regex clara y coherente en cliente, servidor y BD) para que los emojis no rompan consultas, URLs ni el renderizado.
23. **Textos gigantes (ej. bio de 5.000 palabras):** impón `maxLength` en inputs y validación estricta en servidor; en la UI evita desbordamientos usando `break-words`, `overflow-hidden` o `line-clamp-*`.
24. **Campos obligatorios y email vacío:** valida en cliente y servidor que no pasen valores vacíos, `undefined` ni `null` antes de procesar la acción o mostrar mensajes de éxito.
25. **Contraseña de solo espacios:** aplica `.trim()` o rechaza contraseñas compuestas solo por espacios en blanco, exigiendo longitud y fortaleza reales.
26. **Doble clic en envío (Submit twice):** deshabilita botones inmediatamente con estado `isLoading`/`isSubmitting` tras el primer clic y protege los endpoints críticos con idempotencia o prevención de duplicados.

### 2.2 Pagos, Sesiones y Flujos Críticos

27. **Volver atrás durante un pago:** usa claves de idempotencia (_idempotency keys_), bloquea envíos duplicados y comprueba el estado real de la orden en servidor para evitar cobros dobles.
28. **Abandonar el onboarding a medias:** persiste el progreso o permite retomar/reiniciar el flujo limpiamente si el usuario cierra la pestaña a mitad, sin dejar la cuenta bloqueada o rota.
29. **Borrar cuenta y volver a registrarse:** revisa la lógica de borrado (hard o soft delete) para que registrarse de nuevo con el mismo email no falle por `unique constraint` ni herede datos antiguos.
30. **Dos dispositivos/sesiones a la vez:** protege carritos, stock, reservas o pagos frente a condiciones de carrera (_race conditions_), validando el estado actualizado en servidor antes de confirmar.
31. **OAuth con "Ocultar mi correo" (Hide my email):** maneja correctamente correos relay/privados o campos de perfil ausentes en login social (Apple, Google, etc.) sin quedarse en un spinner infinito.

### 2.3 Red y Permisos del Navegador

32. **Modo avión / corte de red en medio de una subida:** detecta pérdidas de conexión, cancela o pausa peticiones limpiamente y muestra error claro con opción de reintento en lugar de congelar el progreso.
33. **Conexión muy lenta:** añade timeouts razonables a las peticiones, estados de carga claros y evita pantallas en blanco o acciones inconsistentes mientras responde el servidor.
34. **Permisos denegados:** si el usuario rechaza cámara, ubicación, notificaciones o portapapeles, ofrece un fallback funcional y un mensaje claro sin romper la vista ni dejar errores no capturados.

### 2.4 Fechas e Internacionalización

35. **Zonas horarias (Time zones):** almacena las fechas en **UTC** en la base de datos y conviértelas a la zona horaria local del usuario solo al renderizar, evitando desfases en rachas (_streaks_), calendarios o registros.
36. **Idiomas, fallbacks y RTL (i18n):** verifica que nunca aparezcan claves crudas (ej. `settings.notifications.title`), exista fallback al idioma por defecto y se usen propiedades lógicas (`ms-*`, `me-*`, `ps-*`, `pe-*` en Tailwind) si se soporta RTL.

---

## FASE 3 — Rendimiento, Base de Datos y Escalabilidad

37. **Caché para consultas repetitivas:** identifica datos que muchos usuarios consultan con el mismo resultado (catálogos, rankings, configuraciones, perfiles públicos) e implementa una capa de caché adecuada (memoria, headers HTTP, `unstable_cache`/revalidate en Next.js o caché externa según el entorno actual).
38. **Tareas lentas en segundo plano (Background Jobs):** detecta operaciones que bloquean la respuesta HTTP (llamadas a LLMs/IA, correos, generación de PDFs/archivos, scraping) y desacoplalas mediante colas/workers o procesos asíncronos con estado consultable para evitar timeouts.
39. **Índices en base de datos:** revisa el esquema (Prisma/SQL/Supabase) y las consultas con `WHERE`, `JOIN` u `ORDER BY` frecuentes (`user_id`, slugs, fechas, estados), y añade índices simples o compuestos para evitar _full table scans_.
40. **Pruebas de carga (Load Testing):** crea un script ligero y reutilizable (`k6`, `autocannon` o Node) dirigido a los endpoints críticos para simular tráfico concurrente e identificar cuellos de botella antes de lanzar.
41. **Backend desacoplado de estado local (Stateless):** verifica que no se guarde estado crítico únicamente en la RAM de un solo proceso (sesiones locales, archivos temporales sin persistencia compartida o bloqueos en memoria), para soportar reinicios o futuro escalado horizontal sin conflictos.

---

## FASE 4 — UI/UX Anti-"AI Slop", Landings, Responsive y Accesibilidad

### 4.1 Diseño Limpio y Microcopy (Apps y Dashboards)

42. **Sin bordes izquierdos de color:** elimina barras o bordes verticales decorativos en el lado izquierdo de cards, alertas o filas (`border-l-4`, etc.); usa espaciado, tipografía o jerarquía visual.
43. **Elimina texto innecesario:** borra descripciones obvias, ayudas redundantes bajo labels y avisos obvios bajo botones (ej. "Haz clic aquí para exportar...").
44. **Nunca anides modales:** reemplaza modales que abren otros modales por inputs inline, autocompletado con chips/tags, popovers ligeros o vistas dedicadas.
45. **Copy directo y sin adornos:** sustituye frases poéticas, exageradas o de marketing artificial por microcopy claro, breve y funcional.
46. **Critica la interfaz y borra todavía más:** quita ruido típico de dashboards genéricos (saludos vacíos como "Bienvenido de nuevo...", tarjetas KPI decorativas sin acción, filtros redundantes y metadatos repetidos en cada fila).
47. **Badges solo para excepciones:** no pongas pills/badges de estado en todas las filas de tablas o listas (ej. "Completado", "A tiempo"); resérvalos para alertas, errores, retrasos o estados que requieran atención.
48. **Cero Layout Shift (CLS):** reserva el espacio exacto (`aspect-ratio`, `width`/`height` fijos o contenedores con dimensiones definidas) para imágenes, banners y bloques asíncronos.
49. **Toda la fila clicable:** en listas y tablas con vista de detalle, elimina enlaces pequeños tipo "Ver" y convierte toda la fila en un `<Link>` o botón accesible con `hover` claro y chevron (`>`) sutil a la derecha.
50. **Patrones de apps reales:** sigue convenciones estándar de UX (ej. en checkout o confirmación, el resumen/total va justo encima del botón principal al final del flujo, no flotando arriba).
51. **Un único skeleton consistente:** evita mostrar estados vacíos ("No hay elementos") antes de terminar de cargar o loaders desconectados del layout; implementa un único patrón de skeleton que imite la estructura real.

### 4.2 Landings, Conversión y Clichés Visuales de IA

52. **Fuera titulares robóticos de fórmula triple ("A, B, C"):** reemplaza titulares staccato del tipo _"[cantidad] X, [cantidad] Y, [promesa genérica]"_ (ej. "35 sectores, 35 diseños, 1 constructor") por un titular directo que explique claramente qué haces y qué gana el usuario.
53. **Elimina pills semitransparentes con puntito y borde:** quita los badges decorativos diminutos (~10–12 px), translúcidos, con outline fino y punto de color (ej. `• Live Examples`) colocados por defecto encima de titulares o secciones.
54. **Sin líneas decorativas junto al texto:** elimina líneas horizontales delante de etiquetas _eyebrow_ (`— TEXTO · AÑO`) y líneas finas verticales junto a párrafos o citas decorativas. Marca jerarquía con espaciado limpio y contraste tipográfico.
55. **Hero section enfocada a una sola acción:** limpia el primer pantallazo (_above the fold_); evita acumular a la vez varios botones, filas de 3 métricas decorativas y widgets laterales complejos. Deja propuesta de valor clara + subtítulo breve + **1 CTA principal** (y un único apoyo visual que sume, sin competir por atención).
56. **Rompe la plantilla visual clónica de IA:** evita repetir el molde de titular _serif_ con 1–2 palabras en cursiva y color de acento seguido de pill + párrafo + doble botón + 3 cifras abajo. Adapta la composición y la jerarquía tipográfica al producto real.
57. **Estructura orientada a conversión (no solo estética):** ordena la página en un recorrido claro: qué problema resuelves → cómo funciona / prueba real → por qué confiar / objeciones → llamada a la acción final. Elimina o simplifica secciones y tarjetas que no ayuden a entender el valor o avanzar al siguiente paso.

### 4.3 Responsive y Accesibilidad

58. **Rotación móvil (Portrait / Landscape):** comprueba que formularios, modales y cabeceras se adapten bien en horizontal sin cortar botones ni perder estado.
59. **Pantallas plegables y proporciones raras:** usa layouts fluidos (Flexbox/Grid sin anchos fijos rígidos) funcionales desde pantallas muy estrechas hasta tablets/plegables.
60. **Texto en tamaño enorme:** emplea unidades relativas (`rem`/`em`) en lugar de alturas fijas en px para botones, navbars y tarjetas, evitando solapes o cortes con fuentes del sistema ampliadas.
61. **Modo oscuro:** detecta colores hardcodeados que rompan el contraste (texto oscuro sobre fondo oscuro o viceversa) al alternar temas.

---

## Formato de tu primera respuesta (Solo Auditoría)

1. **Resumen ejecutivo** (estado actual del proyecto y riesgos principales en 3–5 líneas).
2. **Alcance:** qué fases o puntos concretos se marcan como `N/A` y por qué.
3. **Hallazgos priorizados por severidad (`Crítica` → `Alta` → `Media` → `Baja`)**, agrupados por fase, indicando en cada caso:
   - `[Número de regla]` — Archivo/ruta exacta y línea aproximada
   - Problema detectado y riesgo real
   - Solución concreta que aplicarás
4. **Cierre:** pregúntame qué fase quieres que ejecute primero (recomiendo empezar por **Fase 1: Seguridad** y avanzar una fase por turno para validar cada bloque antes de seguir).
