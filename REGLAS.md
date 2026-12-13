Proyecto: app web para registrar estadísticas de básquet en vivo. Stack: TypeScript estricto, React + Vite, Zustand, Vitest, pnpm. Sin librerías nuevas sin consultar.

Reglas:
1. Hacé SOLO lo que pide la tarea. No adelantes funciones ni refactorices lo que no te pedí.
2. Si algo es ambiguo, preguntá antes de escribir código.
3. NO modifiques src/dominio/ salvo bug real; si hace falta, avisame y explicá por qué.
4. Arquitectura: los eventos son la única fuente de verdad; las estadísticas se calculan con funciones puras. Un evento se crea en el instante del toque (relojMs y zona) y puede quedar pendiente. Los tipos de evento y sus preguntas viven en src/dominio/configEventos.ts, no se programan con if/else sueltos.
5. El reloj se calcula con marcas de tiempo; nunca se cuenta con setInterval.
6. Prioridad de diseño: registrar lo más rápido posible (pocos toques), tablet/notebook en horizontal primero.
7. Nombres de dominio en español, comentarios breves donde la lógica no sea obvia.
8. Al terminar: tests y typecheck deben pasar. Explicá en pocas líneas qué cambiaste y cómo probarlo. Devolvé los archivos completos que modificaste.