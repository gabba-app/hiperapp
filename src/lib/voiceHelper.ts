import { VoiceSettings } from "../types";

// Extender ventana para navegadores con prefijo webkit
declare global {
  interface Window {
    SpeechRecognition: any;
    webkitSpeechRecognition: any;
  }
}

let synth: SpeechSynthesis | null = typeof window !== 'undefined' ? window.speechSynthesis : null;
let recognitionInstance: any = null;

export function getAvailableSpanishVoices(): SpeechSynthesisVoice[] {
  if (!synth) return [];
  const allVoices = synth.getVoices();
  return allVoices.filter(v => v.lang.toLowerCase().startsWith('es'));
}

export function speakText(text: string, settings: VoiceSettings) {
  if (!settings.enabledSpeech || !synth) return;

  // Cancelar narración anterior si existe
  synth.cancel();

  const utterance = new SpeechSynthesisUtterance(text);
  utterance.rate = settings.speechRate || 1.0;
  utterance.volume = settings.speechVolume ?? 1.0;

  const voices = synth.getVoices();
  if (settings.voiceURI) {
    const selected = voices.find(v => v.voiceURI === settings.voiceURI);
    if (selected) utterance.voice = selected;
  } else {
    // Buscar cualquier voz en español
    const esVoice = voices.find(v => v.lang.toLowerCase().includes('es'));
    if (esVoice) utterance.voice = esVoice;
  }

  synth.speak(utterance);
}

export function stopSpeaking() {
  if (synth) synth.cancel();
}

export function setupSpeechRecognition(
  onCommand: (transcript: string) => void,
  onStatusChange: (isListening: boolean, errorMsg?: string) => void,
  continuousMode: boolean = false
) {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  
  if (!SpeechRecognition) {
    onStatusChange(false, "Tu navegador no soporta reconocimiento de voz nativo.");
    return null;
  }

  const recognition = new SpeechRecognition();
  recognition.lang = 'es-ES';
  recognition.continuous = continuousMode;
  recognition.interimResults = false;

  recognition.onstart = () => {
    onStatusChange(true);
  };

  recognition.onresult = (event: any) => {
    const resultsLength = event.results.length;
    const transcript = event.results[resultsLength - 1][0].transcript;
    onCommand(transcript);
  };

  recognition.onerror = (event: any) => {
    if (event.error === 'no-speech') {
      // Benigno en modo continuo
      return;
    }
    onStatusChange(false, `Error de voz: ${event.error}`);
  };

  recognition.onend = () => {
    if (continuousMode && recognitionInstance) {
      try {
        recognition.start();
      } catch(e) {
        onStatusChange(false);
      }
    } else {
      onStatusChange(false);
    }
  };

  recognitionInstance = recognition;
  return recognition;
}

export function startListening() {
  if (recognitionInstance) {
    try {
      recognitionInstance.start();
    } catch (e) {
      console.warn("Ya estaba escuchando o error:", e);
    }
  }
}

export function stopListening() {
  if (recognitionInstance) {
    try {
      recognitionInstance.stop();
    } catch (e) {}
  }
}
