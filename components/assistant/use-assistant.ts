"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { track } from "@vercel/analytics/react";
import type { AskMode } from "@/components/assistant/assistant-data";

export type ChatRole = "user" | "assistant";
export type ChatMessage = { role: ChatRole; content: string };
export type StreamStatus = "idle" | "loading" | "error" | "stopped";

export const UNAVAILABLE_TEXT =
  "AI assistant is temporarily unavailable. You can still explore Yassir's projects and experience.";

type UseAssistantArgs = {
  mode: AskMode;
  projectSlug?: string | null;
  onSubmitted?: () => void;
};

/**
 * Client hook for the /api/ai/ask endpoint: sends the conversation plus a new
 * prompt, streams the SSE reply into `messages`, and exposes stop/retry.
 */
export function useAssistant({ mode, projectSlug, onSubmitted }: UseAssistantArgs) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [status, setStatus] = useState<StreamStatus>("idle");
  const controllerRef = useRef<AbortController | null>(null);
  const messagesRef = useRef<ChatMessage[]>([]);
  const modeRef = useRef(mode);
  const slugRef = useRef(projectSlug);
  const lastPromptRef = useRef("");
  const lastJobRef = useRef<string | null>(null);

  messagesRef.current = messages;
  modeRef.current = mode;
  slugRef.current = projectSlug;

  useEffect(() => () => controllerRef.current?.abort(), []);

  const send = useCallback(
    async (prompt: string, jobDescription?: string) => {
      if (status === "loading") return;
      lastPromptRef.current = prompt;
      lastJobRef.current = jobDescription ?? null;
      onSubmitted?.();

      setMessages((prev) => [...prev, { role: "user", content: prompt }]);
      setStatus("loading");

      const controller = new AbortController();
      controllerRef.current = controller;

      const history = messagesRef.current.slice(-19).map((m) => ({
        role: m.role,
        content: m.content.slice(0, 4000),
      }));
      const body = {
        mode: modeRef.current,
        messages: [...history, { role: "user", content: prompt.slice(0, 4000) }],
        projectSlug: slugRef.current ?? undefined,
        jobDescription: lastJobRef.current ?? undefined,
      };

      try {
        const res = await fetch("/api/ai/ask", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
          signal: controller.signal,
        });

        if (!res.ok) {
          const json = (await res.json().catch(() => null)) as { error?: string } | null;
          setStatus("error");
          setMessages((prev) => [
            ...prev,
            { role: "assistant", content: json?.error ?? UNAVAILABLE_TEXT },
          ]);
          return;
        }

        setMessages((prev) => [
          ...prev,
          { role: "assistant", content: "" },
        ]);

        const reader = res.body?.getReader();
        if (!reader) throw new Error("Empty stream");
        const decoder = new TextDecoder();
        let buffer = "";
        let accumulated = "";
        let finished = false;

        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          let nl;
          while ((nl = buffer.indexOf("\n")) !== -1) {
            const line = buffer.slice(0, nl).trim();
            buffer = buffer.slice(nl + 1);
            if (!line.startsWith("data:")) continue;
            const raw = line.slice(5).trim();
            if (!raw) continue;
            const frame = JSON.parse(raw) as { type?: string; text?: string };
            if (frame.type === "delta" && typeof frame.text === "string") {
              accumulated += frame.text;
              const snapshot = accumulated;
              setMessages((prev) => {
                const next = [...prev];
                next[next.length - 1] = { role: "assistant", content: snapshot };
                return next;
              });
            } else if (frame.type === "done") {
              finished = true;
              setStatus("idle");
            } else if (frame.type === "error") {
              finished = true;
              setStatus("error");
              setMessages((prev) => {
                const next = [...prev];
                next[next.length - 1] = {
                  role: "assistant",
                  content: accumulated || UNAVAILABLE_TEXT,
                };
                return next;
              });
            }
          }
        }
        if (!finished) setStatus("idle");
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") {
          setStatus("stopped");
          return;
        }
        setStatus("error");
        setMessages((prev) => [
          ...prev,
          { role: "assistant", content: UNAVAILABLE_TEXT },
        ]);
      } finally {
        controllerRef.current = null;
      }
    },
    [status, onSubmitted]
  );

  const stop = useCallback(() => controllerRef.current?.abort(), []);

  const retry = useCallback(async () => {
    const prompt = lastPromptRef.current;
    if (!prompt) return;
    await send(prompt, lastJobRef.current ?? undefined);
  }, [send]);

  const clear = useCallback(() => {
    setMessages([]);
    setStatus("idle");
    lastJobRef.current = null;
    void track("assistant_cleared");
  }, []);

  return { messages, status, send, stop, retry, clear };
}