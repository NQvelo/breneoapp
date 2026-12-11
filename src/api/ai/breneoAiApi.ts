import { employerBffFetch } from "@/api/employer/employerBffClient";
import { getJobApplicationsApiBaseUrl } from "@/api/employer/employerJobsApiBase";

export type AiChatMode = "text" | "voice";

export interface AiChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  mode?: AiChatMode;
  createdAt: string;
}

export interface AiConversationSummary {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  messageCount: number;
}

export interface AiConversation extends AiConversationSummary {
  messages: AiChatMessage[];
}

function aiUrl(path: string): string {
  const base = getJobApplicationsApiBaseUrl().replace(/\/$/, "");
  const p = path.startsWith("/") ? path : `/${path}`;
  if (!base) return p;
  return new URL(p, `${base}/`).toString();
}

async function parseErrorDetail(res: Response): Promise<string> {
  try {
    const text = await res.text();
    if (!text.trim()) return `Request failed (${res.status})`;
    const data = JSON.parse(text) as Record<string, unknown>;
    if (typeof data.detail === "string" && data.detail.trim()) {
      return data.detail.trim();
    }
    if (typeof data.error === "string" && data.error.trim()) {
      return data.error.trim();
    }
    return text;
  } catch {
    return `Request failed (${res.status})`;
  }
}

export const breneoAiApi = {
  async listConversations(): Promise<AiConversationSummary[]> {
    const res = await employerBffFetch(aiUrl("/api/ai/conversations"), {
      method: "GET",
      headers: { Accept: "application/json" },
    });
    if (!res.ok) throw new Error(await parseErrorDetail(res));
    const data = (await res.json()) as {
      conversations?: AiConversationSummary[];
    };
    return Array.isArray(data.conversations) ? data.conversations : [];
  },

  async createConversation(title?: string): Promise<AiConversation> {
    const res = await employerBffFetch(aiUrl("/api/ai/conversations"), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({ title }),
    });
    if (!res.ok) throw new Error(await parseErrorDetail(res));
    const data = (await res.json()) as { conversation: AiConversation };
    return data.conversation;
  },

  async getConversation(id: string): Promise<AiConversation> {
    const res = await employerBffFetch(
      aiUrl(`/api/ai/conversations/${encodeURIComponent(id)}`),
      {
        method: "GET",
        headers: { Accept: "application/json" },
      },
    );
    if (!res.ok) throw new Error(await parseErrorDetail(res));
    const data = (await res.json()) as { conversation: AiConversation };
    return data.conversation;
  },

  async deleteConversation(id: string): Promise<void> {
    const res = await employerBffFetch(
      aiUrl(`/api/ai/conversations/${encodeURIComponent(id)}`),
      {
        method: "DELETE",
        headers: { Accept: "application/json" },
      },
    );
    if (!res.ok) throw new Error(await parseErrorDetail(res));
  },

  async sendMessageStream(params: {
    conversationId?: string | null;
    message: string;
    language: "en" | "ka";
    mode: AiChatMode;
    signal?: AbortSignal;
    onConversationId?: (id: string) => void;
    onDelta?: (delta: string) => void;
  }): Promise<{ conversationId: string; message: AiChatMessage }> {
    const res = await employerBffFetch(aiUrl("/api/ai/chat"), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "text/event-stream, application/json",
      },
      body: JSON.stringify({
        conversation_id: params.conversationId || undefined,
        message: params.message,
        language: params.language,
        mode: params.mode,
        stream: true,
      }),
      signal: params.signal,
    });

    if (!res.ok) {
      throw new Error(await parseErrorDetail(res));
    }

    const contentType = res.headers.get("content-type") || "";
    if (!contentType.includes("text/event-stream") || !res.body) {
      const data = (await res.json()) as {
        conversation_id: string;
        message?: AiChatMessage;
        reply?: string;
      };
      if (data.conversation_id) {
        params.onConversationId?.(data.conversation_id);
      }
      const msg: AiChatMessage = data.message ?? {
        id: crypto.randomUUID(),
        role: "assistant",
        content: data.reply || "",
        mode: params.mode,
        createdAt: new Date().toISOString(),
      };
      return { conversationId: data.conversation_id, message: msg };
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let resolvedConvId = params.conversationId || "";
    let fullText = "";
    let finalMessage: AiChatMessage | null = null;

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
          const event = JSON.parse(payload) as {
            type?: string;
            conversation_id?: string;
            delta?: string;
            message?: AiChatMessage;
            detail?: string;
          };
          if (event.type === "meta" && event.conversation_id) {
            resolvedConvId = event.conversation_id;
            params.onConversationId?.(resolvedConvId);
          } else if (event.type === "delta" && typeof event.delta === "string") {
            fullText += event.delta;
            params.onDelta?.(event.delta);
          } else if (event.type === "done") {
            if (event.conversation_id) resolvedConvId = event.conversation_id;
            if (event.message) finalMessage = event.message;
          } else if (event.type === "error") {
            throw new Error(event.detail || "Stream error");
          }
        } catch (err) {
          if (err instanceof Error && err.message !== "Unexpected end of JSON input") {
            // Re-throw explicit stream errors, ignore partial JSON
            if (err.message === "Stream error") throw err;
          }
        }
      }
    }

    return {
      conversationId: resolvedConvId,
      message: finalMessage ?? {
        id: crypto.randomUUID(),
        role: "assistant",
        content: fullText,
        mode: params.mode,
        createdAt: new Date().toISOString(),
      },
    };
  },

  async transcribeVoice(audioBlob: Blob): Promise<string> {
    const res = await employerBffFetch(aiUrl("/api/ai/voice/transcribe"), {
      method: "POST",
      headers: {
        "Content-Type": audioBlob.type || "audio/webm",
        Accept: "application/json",
      },
      body: audioBlob,
    });
    if (!res.ok) throw new Error(await parseErrorDetail(res));
    const data = (await res.json()) as { text?: string };
    return String(data.text || "").trim();
  },
};
