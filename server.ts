import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

const PORT = 3000;

// Inicialización perezosa de Gemini
let aiClient: GoogleGenAI | null = null;
function getAI() {
  if (!aiClient) {
    const key = process.env.GEMINI_API_KEY;
    if (!key) {
      throw new Error("GEMINI_API_KEY no está configurada en las variables de entorno.");
    }
    aiClient = new GoogleGenAI({ apiKey: key });
  }
  return aiClient;
}

async function startServer() {
  const app = express();
  app.use(express.json());

  // Endpoint 1: Desglosar una tarea abrumadora en micropasos fáciles (Anti-Procrastinación)
  app.post("/api/breakdown", async (req, res) => {
    try {
      const { taskTitle, demonType } = req.body;
      const ai = getAI();
      const prompt = `Actúa como un terapeuta o coach compasivo especializado en TDAH, neurodivergencia y gestión ejecutiva.
El usuario tiene una tarea que le resulta abrumadora o genera procrastinación: "${taskTitle}".
Estado actual reportado: "${demonType || 'Procrastinación por abrumación'}".

Por favor, divide esta tarea en 3 a 5 micropasos ridículamente fáciles de empezar (acción de 2 minutos). 
Da un consejo de ánimo muy corto (1 oración) y luego la lista en formato JSON estrictamente válido:
{
  "encouragement": "Frase empática corta",
  "steps": ["Paso 1 muy fácil", "Paso 2", "Paso 3"]
}
Responde únicamente el JSON.`;

      const response = await ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents: prompt,
        config: {
          responseMimeType: "application/json"
        }
      });

      const text = response.text || "{}";
      res.json(JSON.parse(text));
    } catch (error: any) {
      console.error("Error en /api/breakdown:", error);
      res.status(500).json({ 
        error: "No se pudo conectar con el Coach IA.",
        fallback: {
          encouragement: "¡No te preocupes si no hay conexión! Empieza por respirar profundo y hacer solo el 1% de la tarea.",
          steps: ["Preparar el espacio de trabajo", "Hacer la tarea durante solo 3 minutos", "Tomar un vaso de agua y evaluar si seguir"]
        }
      });
    }
  });

  // Endpoint 2: Consejo rápido del Coach IA de Demonios Internos
  app.post("/api/coach-chat", async (req, res) => {
    try {
      const { userMessage, currentState } = req.body;
      const ai = getAI();
      const prompt = `Eres "DaemonCoach", un asistente experto en productividad compasiva, hiperfoco y procrastinación.
Contexto del usuario:
- Estado mental actual: ${JSON.stringify(currentState)}
- Mensaje del usuario: "${userMessage}"

Ofrece una respuesta cálida, directa, sin juzgar, de máximo 3 o 4 párrafos cortos. Si está procrastinando, dale una estrategia suave (como la regla de 5 minutos o body doubling mental). Si está en hiperfoco excesivo (>60 min sin parar), recomiéndale urgentemente pausar, estirar y beber agua para evitar el burnout. Habla en español de forma cercana y clara.`;

      const response = await ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents: prompt
      });

      res.json({ reply: response.text });
    } catch (error: any) {
      console.error("Error en /api/coach-chat:", error);
      res.status(500).json({ error: error.message || "Error al generar consejo de IA." });
    }
  });

  // Middleware de Vite en desarrollo o archivos estáticos en producción
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`🚀 Servidor ejecutándose en http://localhost:${PORT}`);
  });
}

startServer();
