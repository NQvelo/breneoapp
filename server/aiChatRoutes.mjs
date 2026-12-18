/**
 * Breneo AI Assistant BFF routes — Breneo JWT -> Groq API + persistent conversation history.
 *
 * GET    /api/ai/conversations
 * POST   /api/ai/conversations
 * GET    /api/ai/conversations/:id
 * DELETE /api/ai/conversations/:id
 * POST   /api/ai/chat              (supports SSE streaming when stream: true)
 * POST   /api/ai/voice/transcribe  (multipart audio -> Groq Whisper)
 */

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const DATA_DIR = path.resolve(process.cwd(), ".data");
const STORE_PATH = path.join(DATA_DIR, "ai_conversations.json");
const DAILY_NEWS_CACHE_PATH = path.join(DATA_DIR, "daily_news_cache.json");
const VOICE_MAX_BYTES = 20 * 1024 * 1024;

function loadDailyNewsCache() {
  try {
    if (!fs.existsSync(DAILY_NEWS_CACHE_PATH)) return {};
    const raw = fs.readFileSync(DAILY_NEWS_CACHE_PATH, "utf8");
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? parsed
      : {};
  } catch {
    return {};
  }
}

function saveDailyNewsCache(cache) {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(
      DAILY_NEWS_CACHE_PATH,
      JSON.stringify(cache, null, 2),
      "utf8",
    );
  } catch (err) {
    console.error("[ai-routes] failed to save daily news cache:", err);
  }
}

const DEFAULT_SYSTEM_PROMPT =
  "You are Breneo AI, a helpful, concise, and encouraging career, learning, and job-search assistant for the Breneo platform. Help users explore careers, improve their CVs, prepare for interviews, discover courses, and understand job matches. Respond in the user's language (English or Georgian) unless asked otherwise.";

function loadStore() {
  try {
    if (!fs.existsSync(STORE_PATH)) return {};
    const raw = fs.readFileSync(STORE_PATH, "utf8");
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? parsed
      : {};
  } catch {
    return {};
  }
}

function saveStore(store) {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(STORE_PATH, JSON.stringify(store, null, 2), "utf8");
  } catch (err) {
    console.error("[ai-routes] failed to save conversations:", err);
  }
}

function getUserConversations(store, userId) {
  const list = store[String(userId)];
  return Array.isArray(list) ? list : [];
}

function setUserConversations(store, userId, list) {
  store[String(userId)] = list;
  saveStore(store);
}

function makeTitle(text) {
  const clean = String(text || "").trim().replace(/\s+/g, " ");
  if (!clean) return "New conversation";
  return clean.length > 48 ? `${clean.slice(0, 48).trim()}…` : clean;
}

/**
 * @param {import("express").Express} app
 * @param {{
 *   requireUserAuth: (req: import("express").Request, res: import("express").Response) => Promise<{ userId: string } | null>;
 *   readRequestBodyIntoBuffer: (req: import("http").IncomingMessage, maxBytes?: number) => Promise<Buffer>;
 * }} deps
 */
export function registerAiChatRoutes(app, deps) {
  const groqApiKey = () => String(process.env.GROQ_API_KEY || "").trim();
  const groqModel = () =>
    String(process.env.GROQ_CHAT_MODEL || "llama-3.1-8b-instant").trim();
  const groqWhisperModel = () =>
    String(process.env.GROQ_WHISPER_MODEL || "whisper-large-v3-turbo").trim();

  let cachedAvailableChatModel = null;

  async function resolveFallbackChatModel(key, failedModel) {
    if (cachedAvailableChatModel && cachedAvailableChatModel !== failedModel) {
      return cachedAvailableChatModel;
    }
    try {
      const modelsRes = await fetch("https://api.groq.com/openai/v1/models", {
        headers: { Authorization: `Bearer ${key}` },
      });
      if (!modelsRes.ok) return null;
      const payload = await modelsRes.json();
      const ids = (Array.isArray(payload?.data) ? payload.data : [])
        .map((m) => String(m?.id || ""))
        .filter(
          (id) =>
            id &&
            id !== failedModel &&
            !id.includes("whisper") &&
            !id.includes("tts") &&
            !id.includes("guard") &&
            !id.includes("safeguard") &&
            !id.includes("orpheus"),
        );
      const preferred = [
        "llama-3.1-8b-instant",
        "llama-3.3-70b-versatile",
        "openai/gpt-oss-120b",
        "openai/gpt-oss-20b",
        "qwen/qwen3-32b",
      ];
      const match = preferred.find((p) => ids.includes(p)) || ids[0] || null;
      if (match) cachedAvailableChatModel = match;
      return match;
    } catch {
      return null;
    }
  }

  app.get("/api/ai/conversations", async (req, res) => {
    const ctx = await deps.requireUserAuth(req, res);
    if (!ctx) return;
    const store = loadStore();
    const list = getUserConversations(store, ctx.userId)
      .slice()
      .sort((a, b) => (b.updatedAt || "").localeCompare(a.updatedAt || ""))
      .map(({ id, title, createdAt, updatedAt, messages }) => ({
        id,
        title,
        createdAt,
        updatedAt,
        messageCount: Array.isArray(messages) ? messages.length : 0,
      }));
    return res.json({ conversations: list });
  });

  app.post("/api/ai/conversations", async (req, res) => {
    const ctx = await deps.requireUserAuth(req, res);
    if (!ctx) return;
    const raw =
      req.body && typeof req.body === "object" && !Array.isArray(req.body)
        ? req.body
        : {};
    const now = new Date().toISOString();
    const conversation = {
      id: crypto.randomUUID(),
      title: makeTitle(raw.title),
      createdAt: now,
      updatedAt: now,
      messages: [],
    };
    const store = loadStore();
    const list = getUserConversations(store, ctx.userId);
    list.unshift(conversation);
    setUserConversations(store, ctx.userId, list.slice(0, 50));
    return res.status(201).json({ conversation });
  });

  app.get("/api/ai/conversations/:id", async (req, res) => {
    const ctx = await deps.requireUserAuth(req, res);
    if (!ctx) return;
    const store = loadStore();
    const conv = getUserConversations(store, ctx.userId).find(
      (c) => c.id === req.params.id,
    );
    if (!conv) {
      return res.status(404).json({ detail: "Conversation not found" });
    }
    return res.json({ conversation: conv });
  });

  app.delete("/api/ai/conversations/:id", async (req, res) => {
    const ctx = await deps.requireUserAuth(req, res);
    if (!ctx) return;
    const store = loadStore();
    const list = getUserConversations(store, ctx.userId);
    const next = list.filter((c) => c.id !== req.params.id);
    if (next.length === list.length) {
      return res.status(404).json({ detail: "Conversation not found" });
    }
    setUserConversations(store, ctx.userId, next);
    return res.json({ ok: true });
  });

  app.post("/api/ai/chat", async (req, res) => {
    const ctx = await deps.requireUserAuth(req, res);
    if (!ctx) return;

    const raw =
      req.body && typeof req.body === "object" && !Array.isArray(req.body)
        ? req.body
        : {};
    const message = String(raw.message ?? "").trim();
    if (!message) {
      return res.status(400).json({ detail: "message is required" });
    }
    const wantStream = raw.stream !== false;
    const mode = raw.mode === "voice" ? "voice" : "text";
    const language = raw.language === "ka" ? "ka" : "en";
    const now = new Date().toISOString();

    const store = loadStore();
    const list = getUserConversations(store, ctx.userId);
    let conv = raw.conversation_id
      ? list.find((c) => c.id === String(raw.conversation_id))
      : null;

    if (!conv) {
      conv = {
        id: crypto.randomUUID(),
        title: makeTitle(message),
        createdAt: now,
        updatedAt: now,
        messages: [],
      };
      list.unshift(conv);
    }

    const userEntry = {
      id: crypto.randomUUID(),
      role: "user",
      content: message,
      mode,
      createdAt: now,
    };
    conv.messages.push(userEntry);
    if (!conv.title || conv.title === "New conversation") {
      conv.title = makeTitle(message);
    }
    conv.updatedAt = now;
    setUserConversations(store, ctx.userId, list.slice(0, 50));

    const key = groqApiKey();
    if (!key) {
      return res.status(503).json({
        detail: "GROQ_API_KEY is not configured on the server.",
        conversation_id: conv.id,
      });
    }

    const systemContent =
      mode === "voice"
        ? `${DEFAULT_SYSTEM_PROMPT} Keep responses conversational and concise (2-4 sentences) because this is a voice conversation. Preferred language: ${language === "ka" ? "Georgian" : "English"}.`
        : `${DEFAULT_SYSTEM_PROMPT} Preferred language: ${language === "ka" ? "Georgian" : "English"}.`;

    const historyMessages = conv.messages.slice(-20).map((m) => ({
      role: m.role === "assistant" ? "assistant" : "user",
      content: m.content,
    }));

    try {
      const requestGroq = (modelId) =>
        fetch("https://api.groq.com/openai/v1/chat/completions", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${key}`,
          },
          body: JSON.stringify({
            model: modelId,
            messages: [
              { role: "system", content: systemContent },
              ...historyMessages,
            ],
            stream: wantStream,
            temperature: 0.7,
            max_tokens: 1024,
          }),
        });

      const primaryModel = cachedAvailableChatModel || groqModel();
      let upstream = await requestGroq(primaryModel);

      if (!upstream.ok) {
        const errText = await upstream.text();
        if (errText.includes("model_not_found")) {
          const fallbackModel = await resolveFallbackChatModel(
            key,
            primaryModel,
          );
          if (fallbackModel) {
            upstream = await requestGroq(fallbackModel);
          } else {
            return res.status(upstream.status >= 400 ? upstream.status : 502).json({
              detail: errText || "Groq request failed",
              conversation_id: conv.id,
            });
          }
        } else {
          return res.status(upstream.status >= 400 ? upstream.status : 502).json({
            detail: errText || "Groq request failed",
            conversation_id: conv.id,
          });
        }
      }

      if (!upstream.ok) {
        const errText = await upstream.text();
        return res.status(upstream.status >= 400 ? upstream.status : 502).json({
          detail: errText || "Groq request failed",
          conversation_id: conv.id,
        });
      }

      if (!wantStream || !upstream.body) {
        const data = await upstream.json();
        const reply =
          data?.choices?.[0]?.message?.content?.trim() ||
          "I could not generate a response right now.";
        const assistantEntry = {
          id: crypto.randomUUID(),
          role: "assistant",
          content: reply,
          mode,
          createdAt: new Date().toISOString(),
        };
        conv.messages.push(assistantEntry);
        conv.updatedAt = assistantEntry.createdAt;
        setUserConversations(store, ctx.userId, list.slice(0, 50));
        return res.json({
          conversation_id: conv.id,
          message: assistantEntry,
          reply,
        });
      }

      res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
      res.setHeader("Cache-Control", "no-cache, no-transform");
      res.setHeader("Connection", "keep-alive");
      res.write(
        `data: ${JSON.stringify({ type: "meta", conversation_id: conv.id })}\n\n`,
      );

      const reader = upstream.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let fullReply = "";

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed.startsWith("data:")) continue;
          const payload = trimmed.slice(5).trim();
          if (payload === "[DONE]") continue;
          try {
            const parsed = JSON.parse(payload);
            const delta = parsed?.choices?.[0]?.delta?.content;
            if (typeof delta === "string" && delta.length > 0) {
              fullReply += delta;
              res.write(`data: ${JSON.stringify({ type: "delta", delta })}\n\n`);
            }
          } catch {
            // Ignore malformed SSE chunk
          }
        }
      }

      const assistantEntry = {
        id: crypto.randomUUID(),
        role: "assistant",
        content: fullReply.trim() || "I could not generate a response right now.",
        mode,
        createdAt: new Date().toISOString(),
      };
      conv.messages.push(assistantEntry);
      conv.updatedAt = assistantEntry.createdAt;
      setUserConversations(store, ctx.userId, list.slice(0, 50));

      res.write(
        `data: ${JSON.stringify({
          type: "done",
          conversation_id: conv.id,
          message: assistantEntry,
        })}\n\n`,
      );
      res.write("data: [DONE]\n\n");
      return res.end();
    } catch (err) {
      console.error("[ai-routes] chat failed:", err);
      if (!res.headersSent) {
        return res.status(500).json({ detail: "Internal server error" });
      }
      res.write(
        `data: ${JSON.stringify({ type: "error", detail: "Stream interrupted" })}\n\n`,
      );
      return res.end();
    }
  });

  app.post("/api/ai/voice/transcribe", async (req, res) => {
    const ctx = await deps.requireUserAuth(req, res);
    if (!ctx) return;
    const key = groqApiKey();
    if (!key) {
      return res
        .status(503)
        .json({ detail: "GROQ_API_KEY is not configured on the server." });
    }
    try {
      const contentType = req.headers["content-type"] || "";
      const bodyBuffer = await deps.readRequestBodyIntoBuffer(
        req,
        VOICE_MAX_BYTES,
      );
      if (!bodyBuffer || bodyBuffer.length === 0) {
        return res.status(400).json({ detail: "Audio body is required" });
      }

      const upstreamForm = new FormData();
      // Forward raw audio blob if not multipart, or parse simple audio upload
      const mime = contentType.includes("multipart/form-data")
        ? "audio/webm"
        : contentType || "audio/webm";
      const blob = new Blob([bodyBuffer], { type: mime });
      upstreamForm.append("file", blob, "recording.webm");
      upstreamForm.append("model", groqWhisperModel());

      const upstream = await fetch(
        "https://api.groq.com/openai/v1/audio/transcriptions",
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${key}`,
          },
          body: upstreamForm,
        },
      );
      const data = await upstream.json().catch(() => ({}));
      if (!upstream.ok) {
        return res
          .status(upstream.status)
          .json({ detail: data?.error?.message || "Transcription failed" });
      }
      return res.json({ text: String(data?.text || "").trim() });
    } catch (err) {
      console.error("[ai-routes] transcribe failed:", err);
      return res.status(500).json({ detail: "Transcription failed" });
    }
  });

  app.post("/api/ai/daily-news", async (req, res) => {
    const ctx = await deps.requireUserAuth(req, res);
    if (!ctx) return;

    const raw =
      req.body && typeof req.body === "object" && !Array.isArray(req.body)
        ? req.body
        : {};
    const role = String(raw.role || "").trim() || "career and technology";
    const language = raw.language === "ka" ? "ka" : "en";
    const dateKey = new Date().toISOString().slice(0, 10);
    const cacheKey = `${dateKey}|${language}|${role.toLowerCase()}`;

    const cache = loadDailyNewsCache();
    if (cache[cacheKey]) {
      return res.json({ ...cache[cacheKey], cached: true });
    }

    const key = groqApiKey();
    if (!key) {
      return res.status(503).json({
        detail: "GROQ_API_KEY is not configured on the server.",
      });
    }

    const langLabel = language === "ka" ? "Georgian" : "English";
    const systemPrompt =
      `You are Breneo AI, a concise career & industry news curator. ` +
      `Given a user's professional role and today's date (${dateKey}), write a short, practical daily news briefing about important current trends, tools, skills, or market shifts in that field. ` +
      `Do NOT invent fake breaking-news dates, fake statistics, or fake URLs. Focus on real, relevant industry developments and practical takeaways. ` +
      `Respond strictly as a JSON object with keys: "headline" (string, max 12 words), "summary" (string, concise 3-4 sentences suitable for a 5-line preview), and "fullArticle" (string, 2-3 short paragraphs with concrete takeaways). ` +
      `Write all values in ${langLabel}.`;

    try {
      const requestGroq = (modelId) =>
        fetch("https://api.groq.com/openai/v1/chat/completions", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${key}`,
          },
          body: JSON.stringify({
            model: modelId,
            messages: [
              { role: "system", content: systemPrompt },
              {
                role: "user",
                content: `Role: ${role}\nDate: ${dateKey}\nLanguage: ${langLabel}`,
              },
            ],
            temperature: 0.6,
            max_tokens: 700,
            response_format: { type: "json_object" },
          }),
        });

      const primaryModel = cachedAvailableChatModel || groqModel();
      let upstream = await requestGroq(primaryModel);

      if (!upstream.ok) {
        const errText = await upstream.text();
        if (errText.includes("model_not_found")) {
          const fallbackModel = await resolveFallbackChatModel(
            key,
            primaryModel,
          );
          if (fallbackModel) {
            upstream = await requestGroq(fallbackModel);
          } else {
            return res
              .status(upstream.status >= 400 ? upstream.status : 502)
              .json({ detail: errText || "Groq request failed" });
          }
        } else {
          return res
            .status(upstream.status >= 400 ? upstream.status : 502)
            .json({ detail: errText || "Groq request failed" });
        }
      }

      if (!upstream.ok) {
        const errText = await upstream.text();
        return res
          .status(upstream.status >= 400 ? upstream.status : 502)
          .json({ detail: errText || "Groq request failed" });
      }

      const data = await upstream.json();
      const rawContent = String(
        data?.choices?.[0]?.message?.content || "",
      ).trim();

      let parsed = null;
      try {
        parsed = JSON.parse(rawContent);
      } catch {
        const start = rawContent.indexOf("{");
        const end = rawContent.lastIndexOf("}");
        if (start !== -1 && end > start) {
          parsed = JSON.parse(rawContent.slice(start, end + 1));
        }
      }

      const headline = String(parsed?.headline || "").trim();
      const summary = String(parsed?.summary || rawContent || "").trim();
      const fullArticle = String(parsed?.fullArticle || summary).trim();

      const entry = {
        date: dateKey,
        role,
        language,
        headline:
          headline ||
          (language === "ka"
            ? `დღის სიახლეები: ${role}`
            : `Daily News: ${role}`),
        summary,
        fullArticle,
      };

      // Prune entries older than 7 days to keep cache small
      const cutoff = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)
        .toISOString()
        .slice(0, 10);
      for (const k of Object.keys(cache)) {
        if (k.slice(0, 10) < cutoff) {
          delete cache[k];
        }
      }
      cache[cacheKey] = entry;
      saveDailyNewsCache(cache);

      return res.json({ ...entry, cached: false });
    } catch (err) {
      console.error("[ai-routes] daily-news failed:", err);
      return res.status(500).json({ detail: "Failed to generate daily news" });
    }
  });
}
