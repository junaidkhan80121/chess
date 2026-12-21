import { forwardRef, useEffect, useImperativeHandle, useRef, useState, type FormEvent } from "react";
import type { ChatMessage, Color } from "./types";
import "./GameChat.css";

const QUICK = ["gl hf", "gg", "nice", "oops", "thanks"] as const;

interface Props {
  messages: ChatMessage[];
  myColor: Color | null;
  disabled?: boolean;
  onSend: (text: string) => void;
}

export interface GameChatHandle {
  focusInput: () => void;
}

export const GameChat = forwardRef<GameChatHandle, Props>(function GameChat(
  { messages, myColor, disabled, onSend },
  ref
) {
  const [text, setText] = useState("");
  const [open, setOpen] = useState(true);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const unseen = useRef(0);
  const [badge, setBadge] = useState(0);
  const [focusTick, setFocusTick] = useState(0);

  useImperativeHandle(ref, () => ({
    focusInput() {
      setOpen(true);
      setFocusTick((n) => n + 1);
    },
  }));

  useEffect(() => {
    if (!focusTick || !open || disabled) return;
    inputRef.current?.focus();
  }, [focusTick, open, disabled]);

  useEffect(() => {
    if (open) {
      unseen.current = 0;
      setBadge(0);
      listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
      return;
    }
    if (messages.length === 0) return;
    unseen.current += 1;
    setBadge(unseen.current);
  }, [messages, open]);

  useEffect(() => {
    if (!open) return;
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [messages, open]);

  function submit(e: FormEvent) {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed || disabled) return;
    onSend(trimmed);
    setText("");
  }

  return (
    <section className={`game-chat ${open ? "open" : "collapsed"}`} aria-label="Game chat">
      <button
        type="button"
        className="chat-toggle"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
      >
        <span>Chat</span>
        {!open && badge > 0 && <span className="chat-badge">{badge > 9 ? "9+" : badge}</span>}
        <span className="chat-chevron" aria-hidden>
          {open ? "−" : "+"}
        </span>
      </button>

      {open && (
        <>
          <div className="chat-messages" ref={listRef} role="log" aria-live="polite">
            {messages.length === 0 ? (
              <p className="chat-empty">Say gl hf — messages stay in this room.</p>
            ) : (
              messages.map((msg) => {
                const mine = msg.color != null && msg.color === myColor;
                return (
                  <div
                    key={msg.id}
                    className={`chat-line ${mine ? "mine" : ""} ${msg.color ? `side-${msg.color}` : "side-spec"}`}
                  >
                    <span className="chat-name">{msg.name}</span>
                    <span className="chat-text">{msg.text}</span>
                  </div>
                );
              })
            )}
          </div>

          <div className="chat-quick" role="group" aria-label="Quick messages">
            {QUICK.map((q) => (
              <button
                key={q}
                type="button"
                className="chat-quick-btn"
                disabled={disabled}
                onClick={() => onSend(q)}
              >
                {q}
              </button>
            ))}
          </div>

          <form className="chat-form" onSubmit={submit}>
            <input
              ref={inputRef}
              value={text}
              onChange={(e) => setText(e.target.value.slice(0, 120))}
              placeholder={disabled ? "Reconnecting…" : "Message…"}
              maxLength={120}
              disabled={disabled}
              autoComplete="off"
            />
            <button type="submit" disabled={disabled || !text.trim()}>
              Send
            </button>
          </form>
        </>
      )}
    </section>
  );
});
