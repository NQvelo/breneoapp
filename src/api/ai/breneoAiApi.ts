import { BRENEO_API_BASE_URL } from "@/api/auth/config";
import { TokenManager } from "@/api/auth/tokenManager";

export type AiChatMode = "text" | "voice";
export type AiLanguage = "en" | "ka";

export interface AiChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  mode?: AiChatMode;
  sources?: unknown[];
  outOfScope?: boolean;
  createdAt: string;
}

export interface AiConversationSummary {
  id: string;
  title: string;
  language?: AiLanguage;
  createdAt: string;
  updatedAt: string;
  messageCount: number;
}

export interface AiConversation extends AiConversationSummary {
  messages: AiChatMessage[];
}

export interface AiVoiceResponse {
  conversationId: string;
  transcript: string;
  userMessage: AiChatMessage;
  assistantMessage: AiChatMessage;
  sources: unknown[];
  outOfScope: boolean;
  audioBase64?: string;
  audioMimeType?: string;
}

export interface AiErrorPayload {
  code?: string;
  message?: string;
}

export interface DailyNewsItem {
  date: string;
  role: string;
  language: AiLanguage;
  headline: string;
  summary: string;
  fullArticle: string;
  cached?: boolean;
}

export class AiApiError extends Error {
  status: number;
  code?: string;
  retryable: boolean;

  constructor(
    message: string,
    options: { status: number; code?: string; retryable?: boolean },
  ) {
    super(message);
    this.name = "AiApiError";
    this.status = options.status;
    this.code = options.code;
    this.retryable = Boolean(options.retryable);
  }
}

export function formatAiErrorMessage(
  err: unknown,
  lang: AiLanguage,
): { message: string; code?: string; status?: number; retryable: boolean } {
  if (err instanceof AiApiError) {
    if (err.status === 401) {
      return {
        message:
          lang === "ka"
            ? "სესია ამოიწურა. გთხოვ, თავიდან შეხვიდე სისტემაში."
            : "Your session expired. Please sign in again.",
        code: err.code,
        status: err.status,
        retryable: false,
      };
    }
    if (err.status === 429 || err.code === "rate_limit_exceeded") {
      const serverMsg =
        err.message && !/^Request failed \(\d+\)$/.test(err.message)
          ? err.message
          : null;
      return {
        message:
          serverMsg ||
          (lang === "ka"
            ? "მოთხოვნების ლიმიტი ამოიწურა. გთხოვ, ცოტა ხანში სცადე თავიდან."
            : "Rate limit reached. Please wait a moment and try again."),
        code: err.code || "rate_limit_exceeded",
        status: err.status,
        retryable: false,
      };
    }
    if (
      err.status === 503 ||
      err.code === "ai_not_configured" ||
      err.code === "ai_provider_error"
    ) {
      const serverMsg =
        err.message && !/^Request failed \(\d+\)$/.test(err.message)
          ? err.message
          : null;
      return {
        message:
          serverMsg ||
          (lang === "ka"
            ? "Breneo AI ან ხმოვანი სერვისი დროებით მიუწვდომელია."
            : "Breneo AI or voice service is temporarily unavailable."),
        code: err.code || "ai_provider_error",
        status: err.status,
        retryable: false,
      };
    }
    if (err.status === 504 || err.code === "ai_timeout") {
      const serverMsg =
        err.message && !/^Request failed \(\d+\)$/.test(err.message)
          ? err.message
          : null;
      return {
        message:
          serverMsg ||
          (lang === "ka"
            ? "პასუხის დრო ამოიწურა. შეგიძლია თავიდან სცადო."
            : "The AI request timed out. Please try again."),
        code: err.code || "ai_timeout",
        status: err.status,
        retryable: true,
      };
    }
    return {
      message: err.message,
      code: err.code,
      status: err.status,
      retryable: err.retryable,
    };
  }

  return {
    message:
      err instanceof Error
        ? err.message
        : lang === "ka"
          ? "Breneo AI-სთან დაკავშირება ვერ მოხერხდა."
          : "Could not reach Breneo AI.",
    retryable: false,
  };
}

function getAiApiBaseUrl(): string {
  const override = (
    import.meta.env.VITE_AI_API_BASE_URL as string | undefined
  )?.trim();
  const base = override || BRENEO_API_BASE_URL;
  return base.replace(/\/+$/, "");
}

function aiUrl(path: string): string {
  const base = getAiApiBaseUrl();
  const p = path.startsWith("/") ? path : `/${path}`;
  if (!base) return p;
  return new URL(p, `${base}/`).toString();
}

function handleUnauthorizedRedirect(): void {
  if (TokenManager.isInSessionRestoration()) return;
  TokenManager.clearTokens(false);
  if (
    typeof window !== "undefined" &&
    !window.location.pathname.includes("/auth/")
  ) {
    window.location.href = "/auth/login";
  }
}

async function aiFetch(path: string, init?: RequestInit): Promise<Response> {
  let token = await TokenManager.getValidAccessToken();
  if (!token) {
    handleUnauthorizedRedirect();
    throw new AiApiError("Not authenticated", {
      status: 401,
      code: "unauthorized",
    });
  }

  const buildHeaders = (accessToken: string): Headers => {
    const headers = new Headers(init?.headers);
    headers.set("Authorization", `Bearer ${accessToken}`);
    if (init?.body instanceof FormData) {
      headers.delete("Content-Type");
    }
    return headers;
  };

  let res = await fetch(aiUrl(path), {
    ...init,
    headers: buildHeaders(token),
  });

  if (res.status === 401) {
    const refreshed = await TokenManager.refreshAccessToken();
    if (refreshed) {
      res = await fetch(aiUrl(path), {
        ...init,
        headers: buildHeaders(refreshed),
      });
    }
    if (res.status === 401) {
      handleUnauthorizedRedirect();
      throw await parseApiError(res);
    }
  }

  return res;
}

function parseErrorObject(
  data: Record<string, unknown>,
  status: number,
): AiApiError {
  const errObj = data.error;
  if (errObj && typeof errObj === "object") {
    const { code, message } = errObj as AiErrorPayload;
    const msg =
      typeof message === "string" && message.trim()
        ? message.trim()
        : `Request failed (${status})`;
    const errCode = typeof code === "string" ? code : undefined;
    return new AiApiError(msg, {
      status,
      code: errCode,
      retryable: status === 504 || errCode === "ai_timeout",
    });
  }

  const detail =
    typeof data.detail === "string" && data.detail.trim()
      ? data.detail.trim()
      : typeof data.message === "string" && data.message.trim()
        ? data.message.trim()
        : typeof data.error === "string" && data.error.trim()
          ? data.error.trim()
          : `Request failed (${status})`;

  const code = typeof data.code === "string" ? data.code : undefined;
  return new AiApiError(detail, {
    status,
    code,
    retryable: status === 504 || code === "ai_timeout",
  });
}

async function parseApiError(res: Response): Promise<AiApiError> {
  try {
    const text = await res.text();
    if (!text.trim()) {
      return new AiApiError(`Request failed (${res.status})`, {
        status: res.status,
        retryable: res.status === 504,
      });
    }
    const data = JSON.parse(text) as Record<string, unknown>;
    return parseErrorObject(data, res.status);
  } catch {
    return new AiApiError(`Request failed (${res.status})`, {
      status: res.status,
      retryable: res.status === 504,
    });
  }
}

function normalizeMessage(raw: Record<string, unknown>): AiChatMessage {
  const modeRaw = raw.input_mode ?? raw.mode;
  const mode: AiChatMode | undefined =
    modeRaw === "voice" || modeRaw === "text" ? modeRaw : undefined;

  return {
    id: String(raw.id ?? crypto.randomUUID()),
    role: raw.role === "user" ? "user" : "assistant",
    content: String(raw.content ?? ""),
    mode,
    sources: Array.isArray(raw.sources) ? raw.sources : undefined,
    outOfScope:
      typeof raw.out_of_scope === "boolean"
        ? raw.out_of_scope
        : typeof raw.outOfScope === "boolean"
          ? raw.outOfScope
          : undefined,
    createdAt: String(
      raw.created_at ?? raw.createdAt ?? new Date().toISOString(),
    ),
  };
}

function normalizeConversationSummary(
  raw: Record<string, unknown>,
): AiConversationSummary {
  const messages = Array.isArray(raw.messages) ? raw.messages : [];
  return {
    id: String(raw.id ?? ""),
    title: String(raw.title ?? ""),
    language: raw.language === "ka" || raw.language === "en" ? raw.language : undefined,
    createdAt: String(
      raw.created_at ?? raw.createdAt ?? new Date().toISOString(),
    ),
    updatedAt: String(
      raw.updated_at ?? raw.updatedAt ?? raw.created_at ?? new Date().toISOString(),
    ),
    messageCount:
      typeof raw.message_count === "number"
        ? raw.message_count
        : typeof raw.messageCount === "number"
          ? raw.messageCount
          : messages.length,
  };
}

function normalizeConversation(raw: Record<string, unknown>): AiConversation {
  const summary = normalizeConversationSummary(raw);
  const rawMessages = Array.isArray(raw.messages) ? raw.messages : [];
  return {
    ...summary,
    messages: rawMessages.map((m) =>
      normalizeMessage(m as Record<string, unknown>),
    ),
  };
}

export const breneoAiApi = {
  async listConversations(): Promise<AiConversationSummary[]> {
    const res = await aiFetch("/api/ai/conversations/", {
      method: "GET",
      headers: { Accept: "application/json" },
    });
    if (!res.ok) throw await parseApiError(res);
    const data = (await res.json()) as
      | Record<string, unknown>[]
      | {
          conversations?: Record<string, unknown>[];
          results?: Record<string, unknown>[];
        };

    const rawList = Array.isArray(data)
      ? data
      : Array.isArray(data.conversations)
        ? data.conversations
        : Array.isArray(data.results)
          ? data.results
          : [];

    return rawList.map(normalizeConversationSummary);
  },

  async createConversation(
    language: AiLanguage = "ka",
    title?: string,
  ): Promise<AiConversation> {
    const payload: Record<string, unknown> = { language };
    if (title) payload.title = title;

    const res = await aiFetch("/api/ai/conversations/", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw await parseApiError(res);
    const data = (await res.json()) as Record<string, unknown>;
    const convRaw =
      data.conversation && typeof data.conversation === "object"
        ? (data.conversation as Record<string, unknown>)
        : data;
    return normalizeConversation(convRaw);
  },

  async getConversation(id: string): Promise<AiConversation> {
    const res = await aiFetch(
      `/api/ai/conversations/${encodeURIComponent(id)}/`,
      {
        method: "GET",
        headers: { Accept: "application/json" },
      },
    );
    if (!res.ok) throw await parseApiError(res);
    const data = (await res.json()) as Record<string, unknown>;
    const convRaw =
      data.conversation && typeof data.conversation === "object"
        ? (data.conversation as Record<string, unknown>)
        : data;
    return normalizeConversation(convRaw);
  },

  async deleteConversation(id: string): Promise<void> {
    const res = await aiFetch(
      `/api/ai/conversations/${encodeURIComponent(id)}/`,
      {
        method: "DELETE",
        headers: { Accept: "application/json" },
      },
    );
    if (!res.ok) throw await parseApiError(res);
  },

  async sendMessageStream(params: {
    conversationId: string;
    content: string;
    inputMode?: AiChatMode;
    stream?: boolean;
    signal?: AbortSignal;
    onDelta?: (delta: string) => void;
  }): Promise<{
    conversationId: string;
    userMessageId?: string;
    message: AiChatMessage;
  }> {
    const inputMode = params.inputMode ?? "text";
    const stream = params.stream ?? true;

    const res = await aiFetch(
      `/api/ai/conversations/${encodeURIComponent(params.conversationId)}/messages/`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "text/event-stream, application/json",
        },
        body: JSON.stringify({
          content: params.content,
          stream,
          input_mode: inputMode,
        }),
        signal: params.signal,
      },
    );

    if (!res.ok) {
      throw await parseApiError(res);
    }

    const contentType = res.headers.get("content-type") || "";
    if (!contentType.includes("text/event-stream") || !res.body) {
      const data = (await res.json()) as Record<string, unknown>;
      const assistantRaw =
        data.assistant_message && typeof data.assistant_message === "object"
          ? (data.assistant_message as Record<string, unknown>)
          : data.message && typeof data.message === "object"
            ? (data.message as Record<string, unknown>)
            : null;
      const msg: AiChatMessage = assistantRaw
        ? normalizeMessage(assistantRaw)
        : {
            id: String(data.assistant_message_id ?? crypto.randomUUID()),
            role: "assistant",
            content: String(data.reply ?? data.content ?? data.text ?? ""),
            mode: inputMode,
            sources: Array.isArray(data.sources) ? data.sources : undefined,
            outOfScope:
              typeof data.out_of_scope === "boolean"
                ? data.out_of_scope
                : undefined,
            createdAt: new Date().toISOString(),
          };
      return {
        conversationId: String(data.conversation_id ?? params.conversationId),
        userMessageId:
          typeof data.user_message_id === "string"
            ? data.user_message_id
            : undefined,
        message: msg,
      };
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let currentEvent = "";
    let fullText = "";
    let userMessageId: string | undefined;
    let assistantMessageId: string | undefined;
    let sources: unknown[] | undefined;
    let outOfScope: boolean | undefined;
    let finalMessage: AiChatMessage | null = null;

    const processLine = (rawLine: string) => {
      const line = rawLine.replace(/\r$/, "");
      if (line === "") {
        currentEvent = "";
        return;
      }
      if (line.startsWith("event:")) {
        currentEvent = line.slice(6).trim();
        return;
      }
      if (!line.startsWith("data:")) return;

      const payload = line.slice(5).trim();
      if (!payload || payload === "[DONE]") return;

      let parsed: Record<string, unknown>;
      try {
        parsed = JSON.parse(payload) as Record<string, unknown>;
      } catch {
        return;
      }

      const eventType =
        currentEvent || (typeof parsed.type === "string" ? parsed.type : "");

      if (eventType === "delta") {
        const delta =
          typeof parsed.text === "string"
            ? parsed.text
            : typeof parsed.delta === "string"
              ? parsed.delta
              : "";
        if (delta) {
          fullText += delta;
          params.onDelta?.(delta);
        }
      } else if (eventType === "done") {
        if (typeof parsed.user_message_id === "string") {
          userMessageId = parsed.user_message_id;
        }
        if (typeof parsed.assistant_message_id === "string") {
          assistantMessageId = parsed.assistant_message_id;
        }
        if (Array.isArray(parsed.sources)) {
          sources = parsed.sources;
        }
        if (typeof parsed.out_of_scope === "boolean") {
          outOfScope = parsed.out_of_scope;
        }
        if (parsed.message && typeof parsed.message === "object") {
          finalMessage = normalizeMessage(
            parsed.message as Record<string, unknown>,
          );
        }
      } else if (eventType === "error") {
        throw parseErrorObject(parsed, 500);
      }
    };

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        processLine(line);
      }
    }

    if (buffer.trim()) {
      processLine(buffer);
    }

    return {
      conversationId: params.conversationId,
      userMessageId,
      message: finalMessage ?? {
        id: assistantMessageId ?? crypto.randomUUID(),
        role: "assistant",
        content: fullText,
        mode: inputMode,
        sources,
        outOfScope,
        createdAt: new Date().toISOString(),
      },
    };
  },

  async synthesizeSpeech(params: {
    text: string;
    language: AiLanguage;
    signal?: AbortSignal;
  }): Promise<Blob> {
    const res = await aiFetch("/api/ai/tts/", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "audio/mpeg, application/json",
      },
      body: JSON.stringify({
        text: params.text,
        language: params.language,
      }),
      signal: params.signal,
    });
    if (!res.ok) throw await parseApiError(res);
    return res.blob();
  },

  async sendVoiceMessage(params: {
    conversationId: string;
    audioBlob: Blob;
    language?: AiLanguage;
    synthesizeAudio?: boolean;
    signal?: AbortSignal;
  }): Promise<AiVoiceResponse> {
    const formData = new FormData();
    const ext = params.audioBlob.type.toLowerCase().includes("mp4")
      ? "mp4"
      : "webm";
    formData.append("audio", params.audioBlob, `recording.${ext}`);
    if (params.language) {
      formData.append("language", params.language);
    }
    formData.append(
      "synthesize_audio",
      params.synthesizeAudio === false ? "false" : "true",
    );

    const res = await aiFetch(
      `/api/ai/conversations/${encodeURIComponent(params.conversationId)}/voice/`,
      {
        method: "POST",
        headers: {
          Accept: "application/json",
        },
        body: formData,
        signal: params.signal,
      },
    );
    if (!res.ok) throw await parseApiError(res);

    const data = (await res.json()) as Record<string, unknown>;
    const userRaw = (data.user_message ?? {}) as Record<string, unknown>;
    const assistantRaw = (data.assistant_message ?? {}) as Record<
      string,
      unknown
    >;

    return {
      conversationId: String(data.conversation_id ?? params.conversationId),
      transcript: String(data.transcript ?? userRaw.content ?? ""),
      userMessage: normalizeMessage({ ...userRaw, role: "user", input_mode: "voice" }),
      assistantMessage: normalizeMessage({
        ...assistantRaw,
        role: "assistant",
        input_mode: "voice",
      }),
      sources: Array.isArray(data.sources) ? data.sources : [],
      outOfScope: Boolean(data.out_of_scope),
      audioBase64:
        typeof data.audio_base64 === "string" ? data.audio_base64 : undefined,
      audioMimeType:
        typeof data.audio_mime_type === "string"
          ? data.audio_mime_type
          : "audio/mpeg",
    };
  },

  async getDailyNews(params: {
    role: string;
    language: AiLanguage;
  }): Promise<DailyNewsItem> {
    const today = new Date().toISOString().slice(0, 10);
    const cleanRole = params.role.trim() || "career and technology";

    // Try dedicated /api/ai/daily-news endpoint first (e.g. local BFF proxy).
    try {
      const res = await aiFetch("/api/ai/daily-news", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          role: cleanRole,
          language: params.language,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as Record<string, unknown>;
        const summary = String(data.summary ?? "").trim();
        if (summary) {
          return {
            date: String(data.date ?? today),
            role: String(data.role ?? cleanRole),
            language: data.language === "ka" ? "ka" : "en",
            headline: String(data.headline ?? "").trim(),
            summary,
            fullArticle: String(data.fullArticle ?? summary).trim(),
            cached: Boolean(data.cached),
          };
        }
      }
    } catch {
      // Fall through to the existing Breneo AI chat endpoint below.
    }

    // Fallback: use the existing Breneo AI chat endpoint (Groq-backed)
    // and clean up the temporary conversation so chat history stays tidy.
    const langLabel = params.language === "ka" ? "Georgian" : "English";
    const prompt = [
      `Today is ${today}. Write a concise daily industry news briefing for someone working as: ${cleanRole}.`,
      `Focus on current, practical trends, tools, skills, or market shifts in this field.`,
      `Do NOT invent fake breaking-news dates, fake statistics, or fake URLs.`,
      `Respond strictly as a JSON object with keys: "headline" (max 12 words), "summary" (3-4 concise sentences for a 5-line preview), and "fullArticle" (2-3 short paragraphs with key takeaways).`,
      `Write all values in ${langLabel}.`,
    ].join("\n");

    let tempConversationId: string | null = null;
    try {
      const conv = await breneoAiApi.createConversation(
        params.language,
        "Daily News",
      );
      tempConversationId = conv.id;
      const result = await breneoAiApi.sendMessageStream({
        conversationId: conv.id,
        content: prompt,
        inputMode: "text",
        stream: false,
      });
      const rawContent = String(result.message?.content ?? "").trim();
      let parsed: Record<string, unknown> | null = null;
      try {
        parsed = JSON.parse(rawContent) as Record<string, unknown>;
      } catch {
        const start = rawContent.indexOf("{");
        const end = rawContent.lastIndexOf("}");
        if (start !== -1 && end > start) {
          try {
            parsed = JSON.parse(
              rawContent.slice(start, end + 1),
            ) as Record<string, unknown>;
          } catch {
            parsed = null;
          }
        }
      }

      const headline =
        typeof parsed?.headline === "string" && parsed.headline.trim()
          ? parsed.headline.trim()
          : params.language === "ka"
            ? `დღის სიახლეები: ${cleanRole}`
            : `Daily News: ${cleanRole}`;
      const summary =
        typeof parsed?.summary === "string" && parsed.summary.trim()
          ? parsed.summary.trim()
          : rawContent;
      const fullArticle =
        typeof parsed?.fullArticle === "string" && parsed.fullArticle.trim()
          ? parsed.fullArticle.trim()
          : summary;

      if (!summary) {
        throw new Error("Empty daily news response");
      }

      return {
        date: today,
        role: cleanRole,
        language: params.language,
        headline,
        summary,
        fullArticle,
        cached: false,
      };
    } finally {
      if (tempConversationId) {
        void breneoAiApi
          .deleteConversation(tempConversationId)
          .catch(() => undefined);
      }
    }
  },
};
