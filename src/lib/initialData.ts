import { TaskItem } from "../types";

export const initialTasks: TaskItem[] = [
  {
    id: "task-1",
    title: "Beber un vaso de agua al despertar",
    category: "routine_morning",
    completed: false,
    priority: "high"
  },
  {
    id: "task-2",
    title: "Desayunar sin mirar pantallas 10 minutos",
    category: "routine_morning",
    completed: false,
    priority: "medium"
  },
  {
    id: "task-3",
    title: "Revisar correos o mensajes importantes",
    category: "obligation",
    completed: false,
    priority: "high"
  },
  {
    id: "task-4",
    title: "Caminar, escuchar música o jugar algo (Recreación sagrada)",
    category: "recreation",
    completed: false,
    priority: "high"
  },
  {
    id: "task-5",
    title: "Preparar la ropa y organizar el día de mañana",
    category: "routine_night",
    completed: false,
    priority: "medium"
  }
];

export const fallbackCoachAdvice = [
  "No te castigues. El hiperfoco y la procrastinación son dos caras de la misma moneda neurodivergente.",
  "Regla de los 2 minutos: Si hacer el paso 1 toma menos de 2 minutos, hazlo ahora sin pensar.",
  "Cuando sientas parálisis por abrumación, cierra los ojos, respira profundo 3 veces y haz solo el 1% de la tarea.",
  "El descanso recreativo no es un premio por productividad; es combustible biológico obligatorio para tu cerebro."
];
