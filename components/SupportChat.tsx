"use client";

import React, { useState, useRef, useEffect } from "react";
import { useExchange } from "@/lib/ExchangeContext";
import {
  X,
  Send,
  Sparkles,
  Minus,
  HelpCircle,
  RotateCcw,
} from "lucide-react";

interface ChatMessage {
  id: string;
  role: "user" | "model";
  content: string;
}

const QUICK_PROMPTS = [
  "How does escrow work?",
  "What is the daily upload limit?",
  "How do points work?",
  "What if a coupon doesn't work?",
];

/**
 * Renders lightweight inline markdown (**bold**, *italic*, `code`, and leading * / - bullets)
 * as React elements so asterisks never appear as raw characters.
 */
function renderInlineMarkdown(text: string, keyPrefix: string): React.ReactNode[] {
  const tokenRegex = /(\*\*[^*]+\*\*|\*[^*\n]+\*|`[^`\n]+`)/g;
  const parts: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let tokenIdx = 0;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    const key = `${keyPrefix}-${tokenIdx++}`;
    if (token.startsWith("**") && token.endsWith("**")) {
      parts.push(<strong key={key} style={{ fontWeight: 700 }}>{token.slice(2, -2)}</strong>);
    } else if (token.startsWith("*") && token.endsWith("*")) {
      parts.push(<em key={key} style={{ fontStyle: "italic" }}>{token.slice(1, -1)}</em>);
    } else if (token.startsWith("`") && token.endsWith("`")) {
      parts.push(
        <code
          key={key}
          style={{
            fontFamily: "var(--font-mono, monospace)",
            fontSize: "0.9em",
            background: "rgba(0,0,0,0.06)",
            padding: "1px 5px",
            borderRadius: 4,
          }}
        >
          {token.slice(1, -1)}
        </code>
      );
    }
    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }
  return parts;
}

function renderFormattedMessage(content: string): React.ReactNode {
  const lines = content.split("\n");
  return lines.map((line, idx) => {
    const bulletMatch = line.match(/^\s*[-*]\s+(.*)$/);
    const lineContent = bulletMatch ? (
      <>
        <span style={{ marginRight: 6, color: "var(--brand)", fontWeight: 700 }}>•</span>
        {renderInlineMarkdown(bulletMatch[1], `l${idx}`)}
      </>
    ) : (
      renderInlineMarkdown(line, `l${idx}`)
    );

    return (
      <React.Fragment key={`line-${idx}`}>
        {lineContent}
        {idx < lines.length - 1 && <br />}
      </React.Fragment>
    );
  });
}

export default function SupportChat() {
  const { currentUser, sessionEmail } = useExchange();
  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "welcome",
      role: "model",
      content:
        "Hi! 👋 I'm **PromoBot**, your PassThePromo assistant. Ask me anything about uploading, redeeming, escrow points, or site rules!",
    },
  ]);

  // Draggable state (works for both floating bubble and open chat window)
  const [position, setPosition] = useState<{ x: number; y: number } | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const dragRef = useRef<{
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    hasMoved: boolean;
  } | null>(null);

  const containerRef = useRef<HTMLElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const startDrag = (clientX: number, clientY: number) => {
    const elem = containerRef.current;
    if (!elem) return;
    const rect = elem.getBoundingClientRect();
    dragRef.current = {
      startX: clientX,
      startY: clientY,
      origX: rect.left,
      origY: rect.top,
      hasMoved: false,
    };
    setIsDragging(true);
  };

  useEffect(() => {
    const handlePointerMove = (e: MouseEvent | TouchEvent) => {
      if (!dragRef.current || !containerRef.current) return;
      const clientX = "touches" in e ? e.touches[0].clientX : e.clientX;
      const clientY = "touches" in e ? e.touches[0].clientY : e.clientY;

      const deltaX = clientX - dragRef.current.startX;
      const deltaY = clientY - dragRef.current.startY;

      if (Math.abs(deltaX) > 4 || Math.abs(deltaY) > 4) {
        dragRef.current.hasMoved = true;
      }

      const elem = containerRef.current;
      const width = elem.offsetWidth || 380;
      const height = elem.offsetHeight || 520;

      // Keep within viewport boundaries
      const nextX = Math.max(10, Math.min(window.innerWidth - width - 10, dragRef.current.origX + deltaX));
      const nextY = Math.max(10, Math.min(window.innerHeight - height - 10, dragRef.current.origY + deltaY));

      setPosition({ x: nextX, y: nextY });
    };

    const handlePointerUp = () => {
      if (dragRef.current) {
        setIsDragging(false);
      }
    };

    if (isDragging) {
      window.addEventListener("mousemove", handlePointerMove);
      window.addEventListener("mouseup", handlePointerUp);
      window.addEventListener("touchmove", handlePointerMove, { passive: false });
      window.addEventListener("touchend", handlePointerUp);
    }

    return () => {
      window.removeEventListener("mousemove", handlePointerMove);
      window.removeEventListener("mouseup", handlePointerUp);
      window.removeEventListener("touchmove", handlePointerMove);
      window.removeEventListener("touchend", handlePointerUp);
    };
  }, [isDragging]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    if (isOpen) {
      scrollToBottom();
      setTimeout(() => inputRef.current?.focus(), 150);
    }
  }, [isOpen, messages]);

  const handleSend = async (textToSend?: string) => {
    const text = (textToSend || input).trim();
    if (!text || loading) return;

    const userMsg: ChatMessage = {
      id: "u-" + Date.now(),
      role: "user",
      content: text,
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput("");
    setLoading(true);

    try {
      const res = await fetch("/api/support-chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: nextHistory
            .filter((m) => m.id !== "welcome" && m.id !== "welcome-reset")
            .map((m) => ({ role: m.role, content: m.content })),
          userContext: currentUser
            ? {
                email: sessionEmail,
                points: currentUser.points,
                credit_score: currentUser.credit_score,
              }
            : null,
        }),
      });

      const data = await res.json();
      const botReply = data.reply || "Sorry, I could not process that request. Please try again.";

      setMessages((prev) => [
        ...prev,
        {
          id: "m-" + Date.now(),
          role: "model",
          content: botReply,
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: "err-" + Date.now(),
          role: "model",
          content: "I'm having trouble connecting right now. Please check your internet or try again in a moment.",
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const clearChat = () => {
    setMessages([
      {
        id: "welcome-reset",
        role: "model",
        content: "Chat cleared! How else can I assist you with PassThePromo?",
      },
    ]);
  };

  return (
    <aside
      ref={containerRef}
      aria-label="AI Support Chat"
      style={{
        position: "fixed",
        zIndex: 9999,
        fontFamily: "var(--font-sans)",
        userSelect: isDragging ? "none" : "auto",
        touchAction: "none",
        ...(position
          ? { left: position.x, top: position.y, bottom: "auto", right: "auto" }
          : { bottom: 22, right: 22 }),
      }}
    >
      {/* Floating Action Bubble (Chic & Minimalist) */}
      {!isOpen && (
        <div
          role="button"
          tabIndex={0}
          onMouseDown={(e) => {
            if (e.button !== 0) return;
            startDrag(e.clientX, e.clientY);
          }}
          onTouchStart={(e) => {
            startDrag(e.touches[0].clientX, e.touches[0].clientY);
          }}
          onClick={(e) => {
            if (dragRef.current?.hasMoved) return;
            // Smart position-aware opening
            const bubble = (e.currentTarget as HTMLElement).closest("div[role='button']") as HTMLElement | null
              ?? (e.currentTarget as HTMLElement);
            const rect = bubble.getBoundingClientRect();
            const CHAT_W = 380;
            const CHAT_H = 520;
            const PAD = 12;
            const vw = window.innerWidth;
            const vh = window.innerHeight;

            // Horizontal: prefer anchoring right edge of chat to right edge of bubble
            // If that would overflow left, anchor left edge to left of bubble
            let cx = rect.right - CHAT_W;
            if (cx < PAD) cx = rect.left;
            if (cx + CHAT_W > vw - PAD) cx = vw - CHAT_W - PAD;
            cx = Math.max(PAD, cx);

            // Vertical: prefer opening above bubble; fall back to below
            let cy = rect.top - CHAT_H - PAD;
            if (cy < PAD) {
              // Not enough room above — try below
              cy = rect.bottom + PAD;
            }
            if (cy + CHAT_H > vh - PAD) {
              // Still overflows — clamp to bottom
              cy = vh - CHAT_H - PAD;
            }
            cy = Math.max(PAD, cy);

            setPosition({ x: cx, y: cy });
            setIsOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              setIsOpen(true);
            }
          }}
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            padding: "9px 15px 9px 12px",
            borderRadius: 9999,
            background: "linear-gradient(135deg, #1E5E3A 0%, #2A8251 100%)",
            color: "#ffffff",
            border: "1px solid rgba(255, 255, 255, 0.25)",
            boxShadow: isDragging
              ? "0 14px 32px rgba(30, 94, 58, 0.45)"
              : "0 6px 20px rgba(30, 94, 58, 0.3)",
            cursor: isDragging ? "grabbing" : "grab",
            transition: isDragging ? "none" : "box-shadow 0.2s ease, transform 0.2s ease",
            transform: isDragging ? "scale(1.03)" : "none",
          }}
          title="PromoBot Assistant"
        >
          <div
            style={{
              position: "relative",
              width: 26,
              height: 26,
              borderRadius: "50%",
              background: "rgba(255, 255, 255, 0.18)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Sparkles style={{ width: 14, height: 14, color: "#FDE68A" }} />
            <span
              style={{
                position: "absolute",
                top: -1,
                right: -1,
                width: 7,
                height: 7,
                borderRadius: "50%",
                background: "#4ade80",
                border: "1.5px solid #1E5E3A",
              }}
            />
          </div>
          <span style={{ fontSize: 13, fontWeight: 600, letterSpacing: "-0.01em" }}>
            PromoBot
          </span>
        </div>
      )}

      {/* Expanded Chat Window (Chic & Minimalist) */}
      {isOpen && (
        <div
          role="dialog"
          aria-label="PassThePromo Support Chat"
          style={{
            width: 380,
            maxWidth: "calc(100vw - 24px)",
            height: 520,
            maxHeight: "calc(100vh - 40px)",
            background: "#ffffff",
            borderRadius: "var(--radius-lg)",
            border: "1px solid var(--border)",
            boxShadow: isDragging
              ? "0 24px 60px rgba(24, 22, 19, 0.28)"
              : "0 18px 45px rgba(24, 22, 19, 0.16)",
            display: "flex",
            flexDirection: "column",
            overflow: "hidden",
            animation: "chatPop 0.25s cubic-bezier(0.16, 1, 0.3, 1)",
          }}
        >
          {/* Header (Clean Drag Handle) */}
          <div
            onMouseDown={(e) => {
              if ((e.target as HTMLElement).closest("button")) return;
              startDrag(e.clientX, e.clientY);
            }}
            onTouchStart={(e) => {
              if ((e.target as HTMLElement).closest("button")) return;
              startDrag(e.touches[0].clientX, e.touches[0].clientY);
            }}
            style={{
              background: "linear-gradient(135deg, #1E5E3A 0%, #2A8251 100%)",
              color: "#ffffff",
              padding: "13px 16px",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              cursor: isDragging ? "grabbing" : "grab",
              userSelect: "none",
            }}
            title="PromoBot Assistant"
          >
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <div
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: "50%",
                  background: "rgba(255, 255, 255, 0.18)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Sparkles style={{ width: 16, height: 16, color: "#FDE68A" }} />
              </div>
              <div>
                <div style={{ fontSize: 14, fontWeight: 700, display: "flex", alignItems: "center", gap: 6, letterSpacing: "-0.01em" }}>
                  PromoBot
                  <span
                    style={{
                      display: "inline-block",
                      width: 6,
                      height: 6,
                      borderRadius: "50%",
                      background: "#4ade80",
                    }}
                  />
                </div>
                <div style={{ fontSize: 11, opacity: 0.8, marginTop: 1 }}>
                  PassThePromo Assistant
                </div>
              </div>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <button
                type="button"
                onClick={clearChat}
                style={{
                  background: "none",
                  border: "none",
                  color: "#ffffff",
                  opacity: 0.75,
                  cursor: "pointer",
                  padding: 4,
                  display: "flex",
                  borderRadius: 4,
                }}
                title="Restart conversation"
              >
                <RotateCcw style={{ width: 14, height: 14 }} />
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                style={{
                  background: "none",
                  border: "none",
                  color: "#ffffff",
                  opacity: 0.75,
                  cursor: "pointer",
                  padding: 4,
                  display: "flex",
                  borderRadius: 4,
                }}
                title="Minimize"
              >
                <Minus style={{ width: 15, height: 15 }} />
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                style={{
                  background: "none",
                  border: "none",
                  color: "#ffffff",
                  opacity: 0.75,
                  cursor: "pointer",
                  padding: 4,
                  display: "flex",
                  borderRadius: 4,
                }}
                title="Close"
              >
                <X style={{ width: 15, height: 15 }} />
              </button>
            </div>
          </div>

          {/* Messages Area */}
          <div
            style={{
              flex: 1,
              overflowY: "auto",
              padding: "16px 14px",
              display: "flex",
              flexDirection: "column",
              gap: 12,
              background: "var(--canvas)",
            }}
          >
            {messages.map((m) => {
              const isBot = m.role === "model";
              return (
                <div
                  key={m.id}
                  style={{
                    display: "flex",
                    gap: 8,
                    alignItems: "flex-start",
                    alignSelf: isBot ? "flex-start" : "flex-end",
                    maxWidth: "88%",
                  }}
                >
                  {isBot && (
                    <div
                      style={{
                        width: 26,
                        height: 26,
                        borderRadius: "50%",
                        background: "var(--brand-light)",
                        color: "var(--brand)",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        flexShrink: 0,
                        marginTop: 2,
                      }}
                    >
                      <Sparkles style={{ width: 13, height: 13 }} />
                    </div>
                  )}

                  <div
                    style={{
                      padding: "10px 14px",
                      borderRadius: isBot
                        ? "4px 14px 14px 14px"
                        : "14px 4px 14px 14px",
                      background: isBot ? "#ffffff" : "var(--brand)",
                      color: isBot ? "var(--ink)" : "#ffffff",
                      fontSize: 13,
                      lineHeight: 1.45,
                      border: isBot ? "1px solid var(--border)" : "none",
                      boxShadow: "0 1px 3px rgba(0,0,0,0.04)",
                      whiteSpace: "pre-wrap",
                      wordBreak: "break-word",
                    }}
                  >
                    {isBot ? renderFormattedMessage(m.content) : m.content}
                  </div>
                </div>
              );
            })}

            {loading && (
              <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                <div
                  style={{
                    width: 26,
                    height: 26,
                    borderRadius: "50%",
                    background: "var(--brand-light)",
                    color: "var(--brand)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Sparkles style={{ width: 13, height: 13 }} />
                </div>
                <div
                  style={{
                    padding: "8px 14px",
                    borderRadius: "4px 14px 14px 14px",
                    background: "#ffffff",
                    border: "1px solid var(--border)",
                    fontSize: 12.5,
                    color: "var(--ink-muted)",
                    display: "flex",
                    alignItems: "center",
                    gap: 4,
                  }}
                >
                  <span>PromoBot is thinking</span>
                  <span className="dot-pulse" style={{ animation: "pulse 1.2s infinite" }}>...</span>
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Quick Prompt Chips */}
          {messages.length <= 2 && (
            <div
              style={{
                padding: "8px 12px",
                background: "#ffffff",
                borderTop: "1px solid var(--border)",
                display: "flex",
                gap: 6,
                overflowX: "auto",
                whiteSpace: "nowrap",
              }}
            >
              {QUICK_PROMPTS.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => handleSend(p)}
                  disabled={loading}
                  style={{
                    fontSize: 11.5,
                    padding: "4px 9px",
                    borderRadius: 9999,
                    border: "1px solid var(--border)",
                    background: "var(--canvas)",
                    color: "var(--ink-secondary)",
                    cursor: "pointer",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 4,
                    flexShrink: 0,
                  }}
                >
                  <HelpCircle style={{ width: 11, height: 11 }} />
                  {p}
                </button>
              ))}
            </div>
          )}

          {/* Input Bar */}
          <div
            style={{
              padding: "10px 12px",
              background: "#ffffff",
              borderTop: "1px solid var(--border)",
              display: "flex",
              alignItems: "center",
              gap: 8,
            }}
          >
            <input
              ref={inputRef}
              className="input"
              style={{
                flex: 1,
                fontSize: 13,
                padding: "8px 12px",
                borderRadius: "var(--radius-full)",
              }}
              placeholder="Ask PromoBot a question..."
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              disabled={loading}
            />

            <button
              type="button"
              className="btn primary"
              style={{
                width: 36,
                height: 36,
                padding: 0,
                borderRadius: "50%",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0,
              }}
              onClick={() => handleSend()}
              disabled={!input.trim() || loading}
              title="Send message"
            >
              <Send style={{ width: 14, height: 14 }} />
            </button>
          </div>
        </div>
      )}
    </aside>
  );
}
