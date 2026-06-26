import React, { useState, useEffect, useRef } from 'react';
import { 
  Play, Pause, Square, Mic, MicOff, Volume2, VolumeX, 
  Sparkles, CheckCircle2, Circle, Plus, Trash2, Brain, Coffee, ShieldAlert, Heart, 
  Wifi, WifiOff, Calendar, Bell, BellRing, RefreshCw, Lightbulb, User, Check, Clock, ChevronRight
} from 'lucide-react';
import { TaskItem, Category, DemonState, HyperfocusSession, VoiceSettings, AgendaItem, ActiveConsoleTab } from './types';
import { initialTasks, fallbackCoachAdvice } from './lib/initialData';
import { randomNeuroTips } from './lib/tipsData';
import { speakText, setupSpeechRecognition, startListening, stopListening, getAvailableSpanishVoices } from './lib/voiceHelper';

export default function App() {
  // --- ESTADOS CON PERSISTENCIA LOCAL (100% OFFLINE COMPATIBLE) ---
  const [tasks, setTasks] = useState<TaskItem[]>(() => {
    const saved = localStorage.getItem('demon_manager_tasks_v2');
    return saved ? JSON.parse(saved) : initialTasks;
  });

  const [agenda, setAgenda] = useState<AgendaItem[]>(() => {
    const saved = localStorage.getItem('demon_manager_agenda_v2');
    if (saved) return JSON.parse(saved);
    // Ejemplo inicial
    const now = new Date();
    now.setHours(now.getHours() + 1, 0, 0, 0);
    return [{
      id: 'agenda-init',
      title: 'Gimnasia y movimiento neuro-saludable',
      targetTimestamp: now.getTime(),
      formattedDateString: now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      notified30MinBefore: false,
      notifiedExact: false,
      completed: false
    }];
  });

  const [voiceSettings, setVoiceSettings] = useState<VoiceSettings>(() => {
    const saved = localStorage.getItem('demon_manager_voice_v2');
    return saved ? JSON.parse(saved) : {
      enabledSpeech: true,
      enabledRecognition: true,
      continuousMode: true,
      voiceURI: null,
      speechRate: 1.0,
      speechVolume: 1.0,
      userName: 'Matías',
      waterIntervalMinutes: 60,
      hyperfocusBreakMinutes: 30,
      randomTipsActive: true
    };
  });

  const [activeTab, setActiveTab] = useState<ActiveConsoleTab>('dashboard');
  const [routineCategory, setRoutineCategory] = useState<Category>('obligation');
  const [activeDemon, setActiveDemon] = useState<DemonState>('neutral');
  const [currentSession, setCurrentSession] = useState<HyperfocusSession | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(navigator.onLine);

  // --- ESTADOS DEL TEMPORIZADOR DE AGUA ---
  const [waterSecondsRemaining, setWaterSecondsRemaining] = useState<number>(voiceSettings.waterIntervalMinutes * 60);
  const [waterWaitingForOk, setWaterWaitingForOk] = useState<boolean>(false);

  // --- INTERFAZ ---
  const [isListening, setIsListening] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [lastTranscript, setLastTranscript] = useState('');
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [availableVoices, setAvailableVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [currentTipIndex, setCurrentTipIndex] = useState(0);

  // Formularios nuevos
  const [newTaskInput, setNewTaskInput] = useState('');
  const [agendaTitleInput, setAgendaTitleInput] = useState('');
  const [agendaTimeInput, setAgendaTimeInput] = useState('');
  
  // Anti-procrastinación
  const [overwhelmedTask, setOverwhelmedTask] = useState('');
  const [isBreakingDown, setIsBreakingDown] = useState(false);
  const [coachAdvice, setCoachAdvice] = useState<string>(`¡Hola ${voiceSettings.userName}! Tus rutinas y demonios internos están bajo control. Di 'ok' para tomar agua o 'activar hiperfoco'.`);

  // Refs para closures en timers
  const voiceSettingsRef = useRef(voiceSettings);
  voiceSettingsRef.current = voiceSettings;

  // --- SINCRONIZAR LOCALSTORAGE ---
  useEffect(() => {
    localStorage.setItem('demon_manager_tasks_v2', JSON.stringify(tasks));
  }, [tasks]);

  useEffect(() => {
    localStorage.setItem('demon_manager_agenda_v2', JSON.stringify(agenda));
  }, [agenda]);

  useEffect(() => {
    localStorage.setItem('demon_manager_voice_v2', JSON.stringify(voiceSettings));
  }, [voiceSettings]);

  // Conexión
  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Cargar Voces
  useEffect(() => {
    const loadVoices = () => setAvailableVoices(getAvailableSpanishVoices());
    loadVoices();
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      window.speechSynthesis.onvoiceschanged = loadVoices;
    }
  }, []);

  // --- MOTOR 1: TEMPORIZADOR CICLO DE AGUA E HIDRATACIÓN (CADA HORA EXACTA) ---
  useEffect(() => {
    const timer = setInterval(() => {
      if (waterWaitingForOk) {
        // Está esperando confirmación "ok", recordatorio suave cada 3 min
        return;
      }
      setWaterSecondsRemaining(prev => {
        if (prev <= 1) {
          setWaterWaitingForOk(true);
          const name = voiceSettingsRef.current.userName || 'Compañero';
          speakText(`¡${name}! No te olvides de tomar agua. Cuando bebas tu vaso, dime: ok.`, voiceSettingsRef.current);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [waterWaitingForOk]);

  const confirmWaterTaken = () => {
    setWaterWaitingForOk(false);
    setWaterSecondsRemaining(voiceSettings.waterIntervalMinutes * 60);
    speakText(`¡Excelente ${voiceSettings.userName}! Empiezo el conteo de una hora para avisarte de nuevo.`, voiceSettings);
  };

  // --- MOTOR 2: HIPERFOCO (AVISAR CADA 30 MINUTOS) ---
  useEffect(() => {
    let interval: any = null;
    if (currentSession?.isActive && !currentSession?.isPaused) {
      interval = setInterval(() => {
        setCurrentSession(prev => {
          if (!prev) return null;
          const nextSecs = prev.elapsedSeconds + 1;
          const breakSecs = voiceSettingsRef.current.hyperfocusBreakMinutes * 60;

          // Alerta periódica exacta (ej: cada 30 mins)
          if (nextSecs > 0 && nextSecs % breakSecs === 0) {
            const mins = Math.floor(nextSecs / 60);
            speakText(`Atención ${voiceSettingsRef.current.userName}. Llevas ${mins} minutos en hiperfoco con ${prev.taskTitle}. Haz un descanso corto de tres minutos, parpadea y estira la espalda.`, voiceSettingsRef.current);
            return { ...prev, elapsedSeconds: nextSecs, waterAlertCount: prev.waterAlertCount + 1 };
          }
          return { ...prev, elapsedSeconds: nextSecs };
        });
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [currentSession?.isActive, currentSession?.isPaused]);

  // --- MOTOR 3: ALERTAS DE AGENDA (EN PUNTO Y 30 MINUTOS ANTES) ---
  useEffect(() => {
    const agendaChecker = setInterval(() => {
      const now = Date.now();
      const thirtyMinsMs = 30 * 60 * 1000;

      setAgenda(prev => prev.map(item => {
        if (item.completed) return item;

        let updated = { ...item };
        const timeDiff = item.targetTimestamp - now;

        // Alerta exacta (dentro de los últimos 45 segundos)
        if (timeDiff <= 45000 && timeDiff >= -10000 && !item.notifiedExact) {
          updated.notifiedExact = true;
          speakText(`¡Alarma de agenda! ${voiceSettingsRef.current.userName}, es la hora de: ${item.title}.`, voiceSettingsRef.current);
        }

        // Alerta 30 min antes
        if (timeDiff <= thirtyMinsMs && timeDiff > (thirtyMinsMs - 45000) && !item.notified30MinBefore) {
          updated.notified30MinBefore = true;
          speakText(`${voiceSettingsRef.current.userName}, recordá que en treinta minutos tenés: ${item.title}.`, voiceSettingsRef.current);
        }

        return updated;
      }));
    }, 5000);
    return () => clearInterval(agendaChecker);
  }, []);

  // --- ANÁLISIS INTELIGENTE DE COMANDOS DE VOZ ---
  const handleVoiceCommand = (transcript: string) => {
    const clean = transcript.toLowerCase().trim();
    setLastTranscript(clean);
    const name = voiceSettingsRef.current.userName || 'Matías';

    // 1. Confirmar agua ("ok", "listo", "ya tomé", "gracias")
    if ((clean === 'ok' || clean.includes('ok') || clean.includes('listo') || clean.includes('ya tome') || clean.includes('tomado')) && waterWaitingForOk) {
      confirmWaterTaken();
      return;
    }

    // 2. Navegación por voz ("ir a foco", "ir a agenda", "ir a tips", "ir a rutinas")
    if (clean.includes('foco') || clean.includes('asistente') || clean.includes('dashboard') || clean === 'inicio') {
      setActiveTab('dashboard');
      speakText(`${name}, abriendo la sección de foco y asistente.`, voiceSettingsRef.current);
      return;
    }
    if (clean === 'agenda' || clean.includes('abrir agenda') || clean.includes('ver agenda') || clean.includes('ir a agenda')) {
      setActiveTab('agenda');
      speakText(`${name}, abriendo tu agenda inteligente con voz.`, voiceSettingsRef.current);
      return;
    }
    if (clean.includes('tip') || clean.includes('consejo') || clean.includes('ayuda')) {
      setActiveTab('tips');
      playRandomTip();
      return;
    }
    if (clean.includes('rutina') || clean.includes('deberes') || clean.includes('obligaciones') || clean.includes('pendientes')) {
      setActiveTab('rutinas');
      speakText(`${name}, abriendo la lista de tus rutinas y pendientes.`, voiceSettingsRef.current);
      return;
    }

    // 3. Control de modo hiperfoco
    if (clean.includes('empezar hiperfoco') || clean.includes('activar foco')) {
      setActiveTab('dashboard');
      const pending = tasks.find(t => !t.completed);
      startHyperfocus(pending ? pending.title : "Sesión de hiperfoco profundo");
      return;
    }
    if (clean.includes('pausar foco') || clean.includes('pausar hiperfoco')) {
      pauseHyperfocus();
      return;
    }
    if (clean.includes('concluir foco') || clean.includes('terminar foco') || clean.includes('parar foco')) {
      stopHyperfocus();
      return;
    }

    // 4. Agendar actividad por voz (Ej: "agendar gimnasia a las 18:25")
    if (clean.startsWith('agendar') || clean.startsWith('recordar a las') || clean.includes('a las')) {
      parseAndAddAgendaByVoice(clean);
      return;
    }

    // 5. Agregar tarea por voz (Ej: "añadir tarea comprar pan")
    if (clean.startsWith('añadir tarea') || clean.startsWith('crear tarea') || clean.startsWith('agregar tarea') || clean.startsWith('nueva tarea')) {
      const taskText = clean.replace(/añadir tarea|crear tarea|agregar tarea|nueva tarea/g, '').trim();
      if (taskText) {
        const newTask: TaskItem = {
          id: `task-${Date.now()}`,
          title: taskText.charAt(0).toUpperCase() + taskText.slice(1),
          category: routineCategory,
          completed: false,
          priority: 'medium'
        };
        setTasks(prev => [newTask, ...prev]);
        setActiveTab('rutinas');
        speakText(`${name}, he creado y añadido la tarea: ${taskText}`, voiceSettingsRef.current);
      } else {
        speakText(`${name}, por favor dime el nombre de la tarea después de decir añadir tarea.`, voiceSettingsRef.current);
      }
      return;
    }

    // 6. Completar tarea por voz ("completar comprar pan" o "tachar [nombre]")
    if (clean.startsWith('completar') || clean.startsWith('tachar') || clean.startsWith('hecho')) {
      const target = clean.replace(/completar|tachar|hecho/g, '').trim();
      if (target) {
        const found = tasks.find(t => t.title.toLowerCase().includes(target) && !t.completed);
        if (found) {
          toggleTask(found.id);
        } else {
          speakText(`${name}, no encontré ninguna tarea pendiente con el nombre ${target}.`, voiceSettingsRef.current);
        }
      } else {
        speakText(`${name}, dime qué tarea quieres marcar como completada.`, voiceSettingsRef.current);
      }
      return;
    }

    // 7. Desglosar por voz ("desglosar ordenar habitación")
    if (clean.startsWith('desglosar') || clean.startsWith('dividir')) {
      const target = clean.replace(/desglosar|dividir/g, '').trim();
      if (target) {
        setOverwhelmedTask(target);
        setActiveTab('dashboard');
        setTimeout(() => {
          const steps = [
            { id: `s1-${Date.now()}`, text: "Despejar únicamente el centro de tu mesa (30 seg)", done: false },
            { id: `s2-${Date.now()}`, text: `Hacer exactamente 3 minutos cronometrados de: ${target}`, done: false },
            { id: `s3-${Date.now()}`, text: "Beber agua y decidir si continuar 5 minutos más", done: false }
          ];
          setTasks(prev => [{
            id: `brk-${Date.now()}`,
            title: `🎯 [Micropasos] ${target}`,
            category: 'obligation',
            completed: false,
            priority: 'high',
            microSteps: steps,
            isBrokenDown: true
          }, ...prev]);
          speakText(`${name}, he desglosado "${target}" en tres micropasos ridículamente fáciles.`, voiceSettingsRef.current);
        }, 300);
      } else {
        speakText(`${name}, dime el nombre de la actividad que te abruma para desglosarla.`, voiceSettingsRef.current);
      }
      return;
    }

    speakText(`${name}, escuché: "${clean}". Puedes controlar todo por voz diciendo: "ir a rutinas", "añadir tarea comprar leche", "completar comprar leche", "agendar dentista a las 17:30", o "dame un tip".`, voiceSettingsRef.current);
  };

  const parseAndAddAgendaByVoice = (speech: string) => {
    // Buscar patrón "a las HH:MM" o "a las H"
    const match = speech.match(/a las (\d{1,2})(?::(\d{2}))?/);
    if (match) {
      const hours = parseInt(match[1], 10);
      const mins = match[2] ? parseInt(match[2], 10) : 0;

      let title = speech
        .replace(/agendar/g, '')
        .replace(/recordar/g, '')
        .replace(match[0], '')
        .trim();

      if (!title) title = "Actividad agendada por voz";

      const target = new Date();
      target.setHours(hours, mins, 0, 0);
      if (target.getTime() < Date.now()) {
        // Si ya pasó la hora hoy, agendar para mañana
        target.setDate(target.getDate() + 1);
      }

      addAgendaItem(title, target);
      const formattedTime = target.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      speakText(`${voiceSettingsRef.current.userName}, agendado perfectamente: ${title} a las ${formattedTime}. Te avisaré media hora antes.`, voiceSettingsRef.current);
      setActiveTab('agenda');
    } else {
      speakText(`${voiceSettingsRef.current.userName}, no entendí bien la hora. Intenta decir: agendar gimnasia a las dieciocho y veinticinco.`, voiceSettingsRef.current);
    }
  };

  const addAgendaItem = (title: string, targetDate: Date) => {
    const newItem: AgendaItem = {
      id: `agenda-${Date.now()}`,
      title,
      targetTimestamp: targetDate.getTime(),
      formattedDateString: targetDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      notified30MinBefore: false,
      notifiedExact: false,
      completed: false
    };
    setAgenda(prev => [...prev.sort((a, b) => a.targetTimestamp - b.targetTimestamp), newItem]);
  };

  const toggleMic = () => {
    if (isListening) {
      stopListening();
      setIsListening(false);
    } else {
      setVoiceError(null);
      setupSpeechRecognition(handleVoiceCommand, (listening, err) => {
        setIsListening(listening);
        if (err) setVoiceError(err);
      }, voiceSettings.continuousMode);
      startListening();
      speakText(`${voiceSettings.userName}, asistente de voz listo y escuchando. Dime un comando.`, voiceSettings);
    }
  };

  // --- ACCIONES DE HIPERFOCO ---
  const startHyperfocus = (taskTitle: string) => {
    setCurrentSession({
      id: `session-${Date.now()}`,
      taskTitle,
      startTime: Date.now(),
      durationMinutes: 60,
      elapsedSeconds: 0,
      isActive: true,
      isPaused: false,
      waterAlertCount: 0
    });
    setActiveDemon('hyperfocusing');
    speakText(`¡Entendido ${voiceSettings.userName}! Modo hiperfoco activado para: ${taskTitle}. Cronometraré cada media hora para avisarte de un descanso.`, voiceSettings);
  };

  const pauseHyperfocus = () => {
    setCurrentSession(prev => {
      if (!prev) return null;
      const n = !prev.isPaused;
      speakText(`${voiceSettings.userName}, hiperfoco ${n ? 'pausado' : 'reanudado'}.`, voiceSettings);
      return { ...prev, isPaused: n };
    });
  };

  const stopHyperfocus = () => {
    setCurrentSession(null);
    setActiveDemon('neutral');
    speakText(`${voiceSettings.userName}, sesión de hiperfoco concluida. Excelente gestión de tu energía y atención.`, voiceSettings);
  };

  // --- TIPS ALEATORIOS ---
  const playRandomTip = () => {
    const randomIndex = Math.floor(Math.random() * randomNeuroTips.length);
    setCurrentTipIndex(randomIndex);
    const tip = randomNeuroTips[randomIndex];
    speakText(`${voiceSettings.userName}, tip número ${randomIndex + 1}: ${tip}`, voiceSettings);
  };

  // --- GESTIÓN DE TAREAS ---
  const handleAddTask = () => {
    if (!newTaskInput.trim()) return;
    const task: TaskItem = {
      id: `task-${Date.now()}`,
      title: newTaskInput.trim(),
      category: routineCategory,
      completed: false,
      priority: 'medium'
    };
    setTasks(prev => [task, ...prev]);
    setNewTaskInput('');
    speakText(`${voiceSettings.userName}, tarea agregada a ${routineCategory === 'recreation' ? 'Recreación Sagrada' : 'tus rutinas'}.`, voiceSettings);
  };

  const toggleTask = (id: string) => {
    setTasks(prev => prev.map(t => {
      if (t.id === id) {
        const n = !t.completed;
        if (n) speakText(`¡Muy bien ${voiceSettings.userName}! Tarea completada: ${t.title}`, voiceSettings);
        else speakText(`${voiceSettings.userName}, tarea reabierta: ${t.title}`, voiceSettings);
        return { ...t, completed: n };
      }
      return t;
    }));
  };

  const deleteTask = (id: string) => {
    setTasks(prev => prev.filter(t => t.id !== id));
    speakText(`${voiceSettings.userName}, tarea eliminada.`, voiceSettings);
  };

  const formatTimeStr = (totalSecs: number) => {
    const m = Math.floor(totalSecs / 60).toString().padStart(2, '0');
    const s = (totalSecs % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };

  // Desglosar con IA o Offline
  const handleBreakdown = async () => {
    if (!overwhelmedTask.trim()) return;
    setIsBreakingDown(true);
    setActiveDemon('procrastinating');

    if (!isOnline) {
      setTimeout(() => {
        const steps = [
          { id: `s1-${Date.now()}`, text: "Despejar únicamente el centro de tu escritorio (30 segundos)", done: false },
          { id: `s2-${Date.now()}`, text: `Hacer exactamente 3 minutos cronometrados de: ${overwhelmedTask}`, done: false },
          { id: `s3-${Date.now()}`, text: "Beber un sorbo de agua y decidir amablemente si seguir 5 min más", done: false }
        ];
        setTasks(prev => [{
          id: `brk-${Date.now()}`,
          title: `🎯 [Micropasos] ${overwhelmedTask}`,
          category: 'obligation',
          completed: false,
          priority: 'high',
          microSteps: steps,
          isBrokenDown: true
        }, ...prev]);
        setOverwhelmedTask('');
        setIsBreakingDown(false);
        speakText(`¡Entendido ${voiceSettings.userName}! Tarea abrumadora desglosada en tres micropasos ridículamente fáciles.`, voiceSettings);
      }, 500);
      return;
    }

    try {
      const res = await fetch('/api/breakdown', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ taskTitle: overwhelmedTask, demonType: activeDemon })
      });
      const data = await res.json();
      const steps = data.steps?.map((st: string, idx: number) => ({
        id: `stp-${idx}`, text: st, done: false
      })) || [];

      setTasks(prev => [{
        id: `brk-${Date.now()}`,
        title: `✨ ${overwhelmedTask}`,
        category: 'obligation',
        completed: false,
        priority: 'high',
        microSteps: steps,
        isBrokenDown: true
      }, ...prev]);

      setCoachAdvice(data.encouragement || "¡Vamos paso a paso!");
      speakText(`${voiceSettings.userName}, ${data.encouragement || "tarea dividida con éxito."}`, voiceSettings);
      setOverwhelmedTask('');
    } catch (e) {
      setOverwhelmedTask('');
    } finally {
      setIsBreakingDown(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 font-sans flex flex-col items-center p-3 sm:p-6 select-none">
      <div className="w-full max-w-4xl flex flex-col gap-6">
        
        {/* --- BARRA DE ENCABEZADO Y CONEXIÓN RENDER COMPATIBLE --- */}
        <header className="flex flex-wrap items-center justify-between gap-4 bg-slate-900/90 border border-slate-800 p-4 rounded-2xl shadow-xl">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-600/20 border border-indigo-500/40 flex items-center justify-center text-indigo-400">
              <Brain className="w-6 h-6 animate-pulse" />
            </div>
            <div>
              <h1 className="text-lg sm:text-xl font-bold text-white tracking-tight flex items-center gap-2">
                Gestor de Demonios Internos e Hiperfoco
              </h1>
              <p className="text-xs text-slate-400">Asistente manejado por voz • Usuario: <strong className="text-indigo-300">{voiceSettings.userName}</strong></p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 ml-auto">
            {/* Indicador Offline / Online Render */}
            <div className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold ${isOnline ? 'bg-emerald-950/80 text-emerald-300 border border-emerald-800/60' : 'bg-amber-950/80 text-amber-300 border border-amber-800/60'}`}>
              {isOnline ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
              <span>{isOnline ? 'Online' : 'Render Offline 100%'}</span>
            </div>

            {/* BOTÓN MAESTRO DE ASISTENTE DE VOZ */}
            <button 
              onClick={toggleMic}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl font-bold text-sm shadow-lg transition-all ${isListening ? 'bg-rose-600 text-white animate-bounce ring-4 ring-rose-600/30' : 'bg-indigo-600 hover:bg-indigo-500 text-white'}`}
            >
              {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              <span>{isListening ? 'Escuchando Voz...' : 'Voz Asistente'}</span>
            </button>

            {/* Ajustes */}
            <button 
              onClick={() => setShowSettingsModal(true)}
              className="p-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl border border-slate-700 transition-colors"
              title="Ajustes de Matías y Tiempos"
            >
              <User className="w-5 h-5 text-indigo-400" />
            </button>
          </div>
        </header>

        {/* FEEDBACK DE VOZ EN TIEMPO REAL */}
        {lastTranscript && (
          <div className="bg-indigo-950/40 border border-indigo-800/60 px-4 py-2 rounded-xl text-xs text-indigo-300 flex items-center justify-between">
            <span>🎙️ Comando detectado: <strong>"{lastTranscript}"</strong></span>
            <button onClick={() => setLastTranscript('')} className="text-slate-400 hover:text-white">✕</button>
          </div>
        )}

        {voiceError && (
          <div className="bg-rose-950/40 border border-rose-800/60 px-4 py-2 rounded-xl text-xs text-rose-300">
            ⚠️ {voiceError}
          </div>
        )}

        {/* --- BANNER RECORDATORIO HIDRATACIÓN ACTIVADO (PASO A PASO) --- */}
        {waterWaitingForOk && (
          <div className="bg-gradient-to-r from-cyan-900 to-blue-900 border-2 border-cyan-400 p-5 rounded-2xl shadow-2xl flex flex-col sm:flex-row items-center justify-between gap-4 animate-pulse">
            <div className="flex items-center gap-3">
              <div className="text-3xl">💧</div>
              <div>
                <h3 className="text-base font-bold text-white">¡{voiceSettings.userName}! No te olvides de tomar agua</h3>
                <p className="text-xs text-cyan-200">El asistente está pausado esperando confirmación para empezar el conteo de 1 hora.</p>
              </div>
            </div>
            <button
              onClick={confirmWaterTaken}
              className="bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-black px-6 py-3 rounded-xl shadow-lg text-sm flex items-center gap-2 shrink-0 transition-transform hover:scale-105"
            >
              <Check className="w-5 h-5 stroke-[3]" />
              <span>¡OK, Ya tomé! (Reiniciar conteo)</span>
            </button>
          </div>
        )}

        {/* --- NAVEGACIÓN EN PESTAÑAS PRINCIPALES --- */}
        <nav className="grid grid-cols-2 sm:grid-cols-4 gap-2 bg-slate-900/80 p-1.5 rounded-2xl border border-slate-800">
          {[
            { id: 'dashboard', label: '⚡ Foco & Asistente', icon: Sparkles },
            { id: 'agenda', label: '📅 Agenda con Voz', icon: Calendar },
            { id: 'tips', label: '💡 20 Tips Neuro', icon: Lightbulb },
            { id: 'rutinas', label: '📋 Mis Rutinas', icon: CheckCircle2 },
          ].map(t => {
            const Icon = t.icon;
            const isCurr = activeTab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => {
                  setActiveTab(t.id as ActiveConsoleTab);
                  speakText(`${voiceSettings.userName}, cambiando a sección ${t.label.replace(/[^\w\s\u00C0-\u017F]/g, '').trim()}`, voiceSettings);
                }}
                className={`flex items-center justify-center gap-2 py-3 px-3 rounded-xl font-bold text-xs sm:text-sm transition-all ${isCurr ? 'bg-indigo-600 text-white shadow-lg' : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'}`}
              >
                <Icon className="w-4 h-4" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </nav>

        {/* ========================================================================= */}
        {/* VISTA 1: FOCO & ASISTENTE PASO A PASO */}
        {/* ========================================================================= */}
        {activeTab === 'dashboard' && (
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6 animate-fadeIn">
            
            {/* COLUMNA IZQUIERDA: TEMPORIZADORES MAESTROS (7 cols) */}
            <div className="md:col-span-7 flex flex-col gap-6">
              
              {/* Cronómetro Hiperfoco */}
              <div className="bg-gradient-to-b from-indigo-950/40 to-slate-900 border border-indigo-800/60 p-6 rounded-3xl shadow-xl flex flex-col items-center text-center relative">
                <span className="text-xs font-bold uppercase tracking-widest text-indigo-400 mb-2 flex items-center gap-1.5">
                  <Clock className="w-4 h-4" /> Cronómetro Protector de Hiperfoco
                </span>

                {currentSession ? (
                  <div className="flex flex-col items-center w-full my-2">
                    <p className="text-sm text-slate-300 mb-2">Enfocado en: <strong className="text-white">{currentSession.taskTitle}</strong></p>
                    <div className="text-6xl sm:text-7xl font-mono font-black text-white tracking-wider my-3 drop-shadow">
                      {formatTimeStr(currentSession.elapsedSeconds)}
                    </div>
                    <span className="text-xs bg-indigo-900/60 text-indigo-200 px-3 py-1 rounded-full border border-indigo-700/50 mb-6">
                      🔔 Alertas de descanso de 30 min emitidas: {currentSession.waterAlertCount}
                    </span>
                    <div className="flex gap-4">
                      <button 
                        onClick={pauseHyperfocus}
                        className={`px-6 py-3 rounded-xl font-bold text-sm shadow ${currentSession.isPaused ? 'bg-amber-600 text-white' : 'bg-slate-800 hover:bg-slate-700 text-white border border-slate-700'}`}
                      >
                        {currentSession.isPaused ? 'Reanudar Foco' : 'Pausar'}
                      </button>
                      <button 
                        onClick={stopHyperfocus}
                        className="px-6 py-3 rounded-xl font-bold text-sm bg-rose-600/20 hover:bg-rose-600 text-rose-300 hover:text-white border border-rose-800 transition-colors"
                      >
                        Concluir Sesión
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="py-6 flex flex-col items-center">
                    <p className="text-xs text-slate-400 max-w-sm mb-6">
                      Al activar, el asistente te interrumpirá amablemente con voz cada {voiceSettings.hyperfocusBreakMinutes} minutos obligándote a parpadear y estirar.
                    </p>
                    <button
                      onClick={() => startHyperfocus("Sesión de Foco Libre")}
                      className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-500 text-white font-extrabold px-8 py-4 rounded-2xl shadow-xl shadow-indigo-600/20 transition-transform hover:scale-105"
                    >
                      <Play className="w-5 h-5 fill-white" />
                      <span>Activar Modo Hiperfoco</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Parálisis Ejecutiva / Desglosador */}
              <div className="bg-slate-900 border border-slate-800 p-6 rounded-3xl shadow flex flex-col gap-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-amber-300 text-sm sm:text-base flex items-center gap-2">
                    <ShieldAlert className="w-5 h-5 text-amber-400" /> Parálisis por Abrumación
                  </h3>
                  <span className="text-[10px] font-mono bg-slate-800 text-slate-400 px-2 py-0.5 rounded">2-Min Rule</span>
                </div>
                <p className="text-xs text-slate-400">
                  ¿Qué obligación tienes aplazada por demonios de procrastinación? Escríbela y te la cortaremos en 3 micropasos ridículos.
                </p>
                <div className="flex gap-2">
                  <input 
                    type="text"
                    value={overwhelmedTask}
                    onChange={(e) => setOverwhelmedTask(e.target.value)}
                    placeholder="Ej: Ordenar el garaje / Llamar al banco..."
                    className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-amber-500"
                    onKeyDown={(e) => e.key === 'Enter' && handleBreakdown()}
                  />
                  <button
                    onClick={handleBreakdown}
                    disabled={isBreakingDown || !overwhelmedTask.trim()}
                    className="bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-white font-bold px-5 py-2.5 rounded-xl text-sm transition-all shrink-0 flex items-center gap-1.5"
                  >
                    <Sparkles className={`w-4 h-4 ${isBreakingDown ? 'animate-spin' : ''}`} />
                    <span>Desglosar</span>
                  </button>
                </div>
              </div>

            </div>

            {/* COLUMNA DERECHA: ESTADO DE HIDRATACIÓN Y DEMONIOS (5 cols) */}
            <div className="md:col-span-5 flex flex-col gap-6">
              
              {/* Tarjeta Hidratación en segundo plano */}
              <div className="bg-slate-900 border border-slate-800 p-6 rounded-3xl flex flex-col gap-4">
                <div className="flex items-center justify-between border-b border-slate-800/80 pb-3">
                  <span className="font-bold text-sm text-cyan-300 flex items-center gap-2">
                    <RefreshCw className="w-4 h-4 text-cyan-400 animate-spin" style={{ animationDuration: '10s' }} /> Próximo Aviso de Agua
                  </span>
                  <span className="font-mono text-xs bg-slate-950 px-2.5 py-1 rounded-lg text-slate-300 border border-slate-800">
                    {formatTimeStr(waterSecondsRemaining)}
                  </span>
                </div>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Cada {voiceSettings.waterIntervalMinutes} minutos diré con voz: <strong className="text-slate-200">"¡{voiceSettings.userName}! no te olvides de tomar agua"</strong>. Al responder tú <strong className="text-cyan-300">"ok"</strong>, reinicio la hora.
                </p>
                <div className="bg-slate-950 p-3 rounded-xl border border-slate-800/80 text-xs text-slate-300 flex items-center gap-2">
                  <User className="w-4 h-4 text-indigo-400 shrink-0" />
                  <span>Comandos directos: <em>"ok"</em>, <em>"activar hiperfoco"</em>, <em>"agenda"</em>, <em>"tip"</em>.</span>
                </div>
              </div>

              {/* Selector de Estado Emocional */}
              <div className="bg-slate-900 border border-slate-800 p-6 rounded-3xl flex flex-col gap-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">Estado Neurodivergente Actual</h4>
                <div className="grid grid-cols-2 gap-2.5">
                  {[
                    { id: 'neutral', label: 'Equilibrio Zen', color: 'border-slate-700 bg-slate-950 text-slate-300' },
                    { id: 'procrastinating', label: 'Procrastinando', color: 'border-amber-800/60 bg-amber-950/30 text-amber-300' },
                    { id: 'hyperfocusing', label: 'Hiperfoco', color: 'border-indigo-800/60 bg-indigo-950/30 text-indigo-300' },
                    { id: 'recharging', label: 'Recargando', color: 'border-emerald-800/60 bg-emerald-950/30 text-emerald-300' },
                  ].map(d => (
                    <button
                      key={d.id}
                      onClick={() => {
                        setActiveDemon(d.id as DemonState);
                        speakText(`${voiceSettings.userName}, registrando estado emocional: ${d.label}`, voiceSettings);
                      }}
                      className={`p-3 rounded-xl border font-bold text-xs text-center transition-all ${d.color} ${activeDemon === d.id ? 'ring-2 ring-indigo-400 scale-105' : 'opacity-70 hover:opacity-100'}`}
                    >
                      {d.label}
                    </button>
                  ))}
                </div>
              </div>

            </div>

          </div>
        )}

        {/* ========================================================================= */}
        {/* VISTA 2: AGENDA INTELIGENTE CON VOZ */}
        {/* ========================================================================= */}
        {activeTab === 'agenda' && (
          <div className="bg-slate-900 border border-slate-800 p-6 rounded-3xl shadow-xl flex flex-col gap-6 animate-fadeIn">
            <div>
              <h2 className="text-lg font-bold text-white flex items-center gap-2">
                <Calendar className="w-5 h-5 text-indigo-400" /> Agenda Inteligente de Alertas con Voz
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                Puedes decir por voz: <strong className="text-indigo-300">"agendar gimnasia a las 18:25"</strong> o añadir manualmente. El asistente te avisará con voz 30 min antes y exactamente en punto.
              </p>
            </div>

            {/* Añadir manual a agenda */}
            <div className="flex flex-col sm:flex-row gap-3 bg-slate-950 p-4 rounded-2xl border border-slate-800">
              <input 
                type="text"
                value={agendaTitleInput}
                onChange={(e) => setAgendaTitleInput(e.target.value)}
                placeholder="Actividad u obligación (Ej: Gimnasia / Reunión)..."
                className="flex-1 bg-slate-900 border border-slate-800 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-indigo-500"
              />
              <div className="flex gap-2">
                <input 
                  type="time"
                  value={agendaTimeInput}
                  onChange={(e) => setAgendaTimeInput(e.target.value)}
                  className="bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-sm text-slate-200 focus:outline-none"
                />
                <button
                  onClick={() => {
                    if (agendaTitleInput.trim() && agendaTimeInput) {
                      const [h, m] = agendaTimeInput.split(':').map(Number);
                      const dt = new Date();
                      dt.setHours(h, m, 0, 0);
                      if (dt.getTime() < Date.now()) dt.setDate(dt.getDate() + 1);
                      addAgendaItem(agendaTitleInput.trim(), dt);
                      setAgendaTitleInput('');
                      setAgendaTimeInput('');
                      speakText(`${voiceSettings.userName}, agendado perfectamente: ${agendaTitleInput.trim()} a las ${agendaTimeInput}`, voiceSettings);
                    }
                  }}
                  className="bg-indigo-600 hover:bg-indigo-500 text-white font-bold px-5 py-2.5 rounded-xl text-sm transition-colors shrink-0"
                >
                  Agendar
                </button>
              </div>
            </div>

            {/* Lista de citas programadas */}
            <div className="flex flex-col gap-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">Recordatorios Programados ({agenda.length})</h3>
              {agenda.length === 0 ? (
                <div className="text-center py-10 text-slate-600 text-xs border border-dashed border-slate-800 rounded-2xl">
                  No hay actividades agendadas. Di por voz: "Agendar terapia a las 16:30".
                </div>
              ) : (
                agenda.map(item => {
                  const minsLeft = Math.round((item.targetTimestamp - Date.now()) / 60000);
                  return (
                    <div 
                      key={item.id}
                      className={`p-4 rounded-2xl border flex items-center justify-between gap-4 transition-all ${item.completed ? 'bg-slate-950/40 border-slate-900 opacity-50' : 'bg-slate-950 border-slate-800 hover:border-slate-700'}`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <button 
                          onClick={() => setAgenda(prev => prev.map(a => a.id === item.id ? { ...a, completed: !a.completed } : a))}
                          className="text-indigo-400 hover:text-indigo-300"
                        >
                          {item.completed ? <CheckCircle2 className="w-5 h-5" /> : <Circle className="w-5 h-5 text-slate-600" />}
                        </button>
                        <div>
                          <p className={`text-sm font-semibold truncate ${item.completed ? 'line-through text-slate-500' : 'text-slate-200'}`}>{item.title}</p>
                          <div className="flex items-center gap-2 text-xs text-slate-400 mt-0.5">
                            <span className="font-mono bg-indigo-950/60 text-indigo-300 px-2 py-0.5 rounded border border-indigo-900/50">🕒 {item.formattedDateString}</span>
                            <span>({minsLeft > 0 ? `en ${minsLeft} min` : minsLeft === 0 ? '¡Ahora mismo!' : 'Ya pasó'})</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span className={`text-[10px] px-2 py-1 rounded-full border ${item.notified30MinBefore ? 'bg-emerald-950 text-emerald-400 border-emerald-800' : 'bg-slate-900 text-slate-500 border-slate-800'}`}>
                          {item.notified30MinBefore ? 'Aviso 30m listo' : 'Pendiente 30m'}
                        </span>
                        <button
                          onClick={() => setAgenda(prev => prev.filter(a => a.id !== item.id))}
                          className="p-1.5 hover:bg-rose-950/40 text-slate-600 hover:text-rose-400 rounded-lg"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* VISTA 3: 20 TIPS ALEATORIOS PARA DEMONIOS INTERNOS */}
        {/* ========================================================================= */}
        {activeTab === 'tips' && (
          <div className="bg-slate-900 border border-slate-800 p-6 rounded-3xl shadow-xl flex flex-col gap-6 animate-fadeIn">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-white flex items-center gap-2">
                  <Lightbulb className="w-5 h-5 text-amber-400" /> 20 Tips Neurodivergentes Almacenados (Offline)
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">Estrategias probadas para vencer el hiperfoco excesivo y la procrastinación.</p>
              </div>
              <button 
                onClick={playRandomTip}
                className="bg-amber-600 hover:bg-amber-500 text-white font-bold px-4 py-2 rounded-xl text-xs flex items-center gap-1.5 shadow"
              >
                <RefreshCw className="w-3.5 h-3.5" /> Aleatorio + Voz
              </button>
            </div>

            {/* Tip destacado actual */}
            <div className="bg-gradient-to-r from-amber-950/40 to-slate-950 border-2 border-amber-500/50 p-6 rounded-2xl flex flex-col gap-3">
              <span className="text-xs font-mono text-amber-400 font-bold">⭐ TIP DESTACADO #{currentTipIndex + 1} DE 20</span>
              <p className="text-base sm:text-lg font-medium text-white leading-relaxed italic">
                "{randomNeuroTips[currentTipIndex]}"
              </p>
              <button 
                onClick={() => speakText(`${voiceSettings.userName}, el tip destacado dice: ${randomNeuroTips[currentTipIndex]}`, voiceSettings)}
                className="self-start text-xs text-amber-300 hover:underline flex items-center gap-1 mt-1"
              >
                <Volume2 className="w-3.5 h-3.5" /> Leer en voz alta
              </button>
            </div>

            {/* Grilla completa de 20 tips */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {randomNeuroTips.map((tip, idx) => (
                <div 
                  key={idx}
                  onClick={() => {
                    setCurrentTipIndex(idx);
                    speakText(`${voiceSettings.userName}, tip número ${idx + 1}: ${tip}`, voiceSettings);
                  }}
                  className={`p-3.5 rounded-xl border text-xs cursor-pointer transition-all flex flex-col justify-between gap-2 ${currentTipIndex === idx ? 'bg-amber-950/40 border-amber-600 text-slate-100 ring-1 ring-amber-500' : 'bg-slate-950 border-slate-800/80 hover:border-slate-700 text-slate-300'}`}
                >
                  <div className="flex items-start gap-2">
                    <span className="font-mono font-bold text-amber-500 shrink-0">#{idx + 1}</span>
                    <p className="leading-snug">{tip}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* VISTA 4: MIS RUTINAS Y OBLIGACIONES */}
        {/* ========================================================================= */}
        {activeTab === 'rutinas' && (
          <div className="bg-slate-900 border border-slate-800 p-6 rounded-3xl shadow-xl flex flex-col gap-6 animate-fadeIn">
            <div>
              <h2 className="text-lg font-bold text-white">Mis Rutinas Ancla y Recreación</h2>
              <p className="text-xs text-slate-400">Mantén tus obligaciones equilibradas con tu tiempo sagrado de juego.</p>
            </div>

            {/* Selector de subcategoría */}
            <div className="flex flex-wrap gap-2 bg-slate-950 p-1.5 rounded-xl border border-slate-800">
              {[
                { id: 'routine_morning', label: '☀️ Mañana' },
                { id: 'obligation', label: '💼 Obligaciones' },
                { id: 'recreation', label: '🎨 Recreación Sagrada' },
                { id: 'routine_night', label: '🌙 Noche' },
              ].map(c => (
                <button
                  key={c.id}
                  onClick={() => {
                    setRoutineCategory(c.id as Category);
                    speakText(`${voiceSettings.userName}, mostrando categoría ${c.label.replace(/[^\w\s\u00C0-\u017F]/g, '').trim()}`, voiceSettings);
                  }}
                  className={`flex-1 py-2 px-3 rounded-lg font-bold text-xs transition-all ${routineCategory === c.id ? 'bg-indigo-600 text-white shadow' : 'text-slate-400 hover:text-white'}`}
                >
                  {c.label}
                </button>
              ))}
            </div>

            {/* Añadir nueva tarea */}
            <div className="flex gap-2">
              <input 
                type="text"
                value={newTaskInput}
                onChange={(e) => setNewTaskInput(e.target.value)}
                placeholder={`Añadir a ${routineCategory}...`}
                className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-indigo-500"
                onKeyDown={(e) => e.key === 'Enter' && handleAddTask()}
              />
              <button
                onClick={handleAddTask}
                className="bg-indigo-600 hover:bg-indigo-500 text-white px-5 rounded-xl font-bold text-sm"
              >
                +
              </button>
            </div>

            {/* Lista de tareas filtrada */}
            <div className="flex flex-col gap-2.5">
              {tasks.filter(t => t.category === routineCategory).length === 0 ? (
                <div className="text-center py-10 text-slate-600 text-xs border border-dashed border-slate-800 rounded-2xl">
                  Categoría libre de pendientes.
                </div>
              ) : (
                tasks.filter(t => t.category === routineCategory).map(t => (
                  <div 
                    key={t.id}
                    className={`p-4 rounded-2xl border transition-all flex flex-col gap-2 ${t.completed ? 'bg-slate-950/30 border-slate-900 opacity-50' : 'bg-slate-950 border-slate-800'}`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 flex-1 min-w-0 cursor-pointer" onClick={() => toggleTask(t.id)}>
                        {t.completed ? <CheckCircle2 className="w-5 h-5 text-indigo-400 shrink-0" /> : <Circle className="w-5 h-5 text-slate-600 shrink-0" />}
                        <span className={`text-sm ${t.completed ? 'line-through text-slate-500' : 'text-slate-200 font-medium'}`}>{t.title}</span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        {!t.completed && (
                          <button 
                            onClick={() => {
                              setActiveTab('dashboard');
                              startHyperfocus(t.title);
                            }}
                            className="px-2.5 py-1 bg-indigo-950/60 hover:bg-indigo-600 text-indigo-300 hover:text-white rounded-lg text-xs font-semibold flex items-center gap-1 border border-indigo-900/50"
                          >
                            <Play className="w-3 h-3 fill-current" /> Foco
                          </button>
                        )}
                        <button onClick={() => deleteTask(t.id)} className="p-1.5 hover:bg-rose-950/40 text-slate-600 hover:text-rose-400 rounded-lg">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {t.microSteps && t.microSteps.length > 0 && !t.completed && (
                      <div className="pl-8 pt-1 border-t border-slate-900 flex flex-col gap-1 text-xs text-slate-300">
                        <span className="text-[10px] font-bold text-amber-400 uppercase">Micropasos de 2 minutos:</span>
                        {t.microSteps.map((m, i) => <div key={i}>• {m.text}</div>)}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* --- MODAL AJUSTES DE VOZ Y MATÍAS --- */}
        {showSettingsModal && (
          <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="bg-slate-900 border border-slate-800 w-full max-w-lg rounded-3xl p-6 shadow-2xl flex flex-col gap-5 animate-fadeIn">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <h3 className="text-lg font-bold text-white flex items-center gap-2">
                  <User className="w-5 h-5 text-indigo-400" /> Ajustes del Asistente y Tiempos
                </h3>
                <button onClick={() => setShowSettingsModal(false)} className="text-slate-400 hover:text-white font-bold">✕</button>
              </div>

              <div className="flex flex-col gap-4 text-xs">
                <div className="flex flex-col gap-1.5">
                  <label className="text-slate-400 font-semibold">Tu Nombre (Para que te diga "¡Matías! toma agua"):</label>
                  <input 
                    type="text"
                    value={voiceSettings.userName}
                    onChange={(e) => setVoiceSettings({ ...voiceSettings, userName: e.target.value || 'Matías' })}
                    className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-indigo-500"
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="flex flex-col gap-1.5">
                    <label className="text-slate-400">Aviso Agua (Minutos):</label>
                    <select 
                      value={voiceSettings.waterIntervalMinutes}
                      onChange={(e) => {
                        const mins = Number(e.target.value);
                        setVoiceSettings({ ...voiceSettings, waterIntervalMinutes: mins });
                        setWaterSecondsRemaining(mins * 60);
                      }}
                      className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white"
                    >
                      <option value={1}>1 minuto (Demo test)</option>
                      <option value={30}>30 minutos</option>
                      <option value={60}>60 minutos (1 hora)</option>
                      <option value={90}>90 minutos</option>
                    </select>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label className="text-slate-400">Descanso Hiperfoco (Min):</label>
                    <select 
                      value={voiceSettings.hyperfocusBreakMinutes}
                      onChange={(e) => setVoiceSettings({ ...voiceSettings, hyperfocusBreakMinutes: Number(e.target.value) })}
                      className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white"
                    >
                      <option value={1}>1 minuto (test)</option>
                      <option value={20}>20 minutos</option>
                      <option value={30}>30 minutos</option>
                      <option value={45}>45 minutos</option>
                    </select>
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-slate-400">Seleccionar Voz en Español:</label>
                  <select 
                    value={voiceSettings.voiceURI || ''}
                    onChange={(e) => setVoiceSettings({ ...voiceSettings, voiceURI: e.target.value || null })}
                    className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white"
                  >
                    <option value="">Automática Nata del Sistema</option>
                    {availableVoices.map(v => <option key={v.voiceURI} value={v.voiceURI}>{v.name} ({v.lang})</option>)}
                  </select>
                </div>

                <label className="flex items-center gap-3 bg-slate-950 p-3 rounded-xl border border-slate-800 cursor-pointer mt-2">
                  <input 
                    type="checkbox"
                    checked={voiceSettings.enabledSpeech}
                    onChange={(e) => setVoiceSettings({ ...voiceSettings, enabledSpeech: e.target.checked })}
                    className="rounded accent-indigo-600"
                  />
                  <span className="text-slate-200 font-semibold">Activar narración de voz hablada</span>
                </label>
              </div>

              <button
                onClick={() => {
                  setShowSettingsModal(false);
                  speakText(`¡Excelente ${voiceSettings.userName}! He guardado tus nuevos ajustes.`, voiceSettings);
                }}
                className="bg-indigo-600 hover:bg-indigo-500 text-white font-bold py-3 rounded-xl shadow mt-2"
              >
                Guardar y Cerrar
              </button>
            </div>
          </div>
        )}

        <footer className="text-center text-[11px] text-slate-500 mt-4 pb-8">
          Compatible con Render, Vercel y Cloud Run • Almacenamiento local persistente sin requerir internet permanente.
        </footer>

      </div>
    </div>
  );
}
