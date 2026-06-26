export type Category = 'routine_morning' | 'routine_afternoon' | 'routine_night' | 'obligation' | 'recreation';

export interface TaskItem {
  id: string;
  title: string;
  category: Category;
  completed: boolean;
  dueDate?: string;
  priority: 'low' | 'medium' | 'high';
  microSteps?: { id: string; text: string; done: boolean }[];
  isBrokenDown?: boolean;
}

export type DemonState = 'neutral' | 'procrastinating' | 'hyperfocusing' | 'recharging';

export interface HyperfocusSession {
  id: string;
  taskTitle: string;
  startTime: number;
  durationMinutes: number;
  elapsedSeconds: number;
  isActive: boolean;
  isPaused: boolean;
  waterAlertCount: number;
}

export interface AgendaItem {
  id: string;
  title: string;
  targetTimestamp: number; // ms
  formattedDateString: string;
  notified30MinBefore: boolean;
  notifiedExact: boolean;
  completed: boolean;
}

export interface VoiceSettings {
  enabledSpeech: boolean;
  enabledRecognition: boolean;
  continuousMode: boolean; // Modo Siempre Escuchando
  voiceURI: string | null;
  speechRate: number;
  speechVolume: number;
  userName: string; // "Matías"
  waterIntervalMinutes: number; // 60
  hyperfocusBreakMinutes: number; // 30
  randomTipsActive: boolean;
}

export type ActiveConsoleTab = 'dashboard' | 'agenda' | 'tips' | 'rutinas';
