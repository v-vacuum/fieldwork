import { type FormEvent, Fragment, type ReactNode, useRef, useState } from "react";
import { Link } from "react-router";
import { API_HEADERS, useApi } from "../api.ts";
import { Button, Field, Textarea } from "../ui/controls.tsx";
import { Dialog } from "../ui/Dialog.tsx";

type Message = { role: "user" | "assistant"; content: string };

const SUGGESTIONS = [
  "Which campaign has the lowest margin, and why?",
  "Which locations have the best cost per sample?",
  "What needs my attention this week?",
  "Who is working the most upcoming shifts?",
];

/** Renders the small Markdown subset the assistant is asked to use: links, bold and bullets. */
function renderInline(text: string): ReactNode[] {
  const parts: ReactNode[] = [];
  const pattern = /\[([^\]]+)\]\((\/(?!\/)[^)\s]*)\)|\*\*([^*]+)\*\*/g;
  let last = 0;
  for (const m of text.matchAll(pattern)) {
    parts.push(text.slice(last, m.index));
    if (m[1]) parts.push(<Link key={m.index} to={m[2]}>{m[1]}</Link>);
    else parts.push(<strong key={m.index}>{m[3]}</strong>);
    last = m.index + m[0].length;
  }
  parts.push(text.slice(last));
  return parts;
}

function Markdown({ text }: { text: string }) {
  const blocks = text.split(/\n{2,}/);
  return (
    <div className="markdown">
      {blocks.map((block, i) => {
        const lines = block.split("\n");
        if (lines.every((l) => /^\s*[-*] /.test(l))) {
          return (
            <ul key={i}>
              {lines.map((l, j) => (
                <li key={j}>{renderInline(l.replace(/^\s*[-*] /, ""))}</li>
              ))}
            </ul>
          );
        }
        return (
          <p key={i}>
            {lines.map((l, j) => (
              <Fragment key={j}>
                {j > 0 && <br />}
                {renderInline(l)}
              </Fragment>
            ))}
          </p>
        );
      })}
    </div>
  );
}

export function AiPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const status = useApi<{ enabled: boolean }>("/ai/status");
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);

  const ask = async (question: string) => {
    if (!question.trim() || busy) return;
    const history: Message[] = [...messages, { role: "user", content: question.trim() }];
    setMessages([...history, { role: "assistant", content: "" }]);
    setInput("");
    setBusy(true);
    setError(null);
    abort.current = new AbortController();
    try {
      const res = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { ...API_HEADERS, "Content-Type": "application/json" },
        body: JSON.stringify({ messages: history }),
        signal: abort.current.signal,
      });
      if (!res.ok || !res.body) {
        const data = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(data?.error ?? "The assistant couldn't answer.");
      }
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let text = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        text += value;
        setMessages([...history, { role: "assistant", content: text }]);
      }
    } catch (err) {
      if ((err as Error).name !== "AbortError") {
        setError((err as Error).message);
        setMessages(history);
      }
    } finally {
      setBusy(false);
    }
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    void ask(input);
  };

  return (
    <Dialog
      open={open}
      onClose={() => {
        abort.current?.abort();
        onClose();
      }}
      placement="side"
      title="Ask a question"
      subtitle="Answers come from your campaign data. Read-only."
      footer={
        <form className="stack-sm ai-form" onSubmit={submit}>
          <Field label="Question">
            {(p) => (
              <Textarea
                {...p}
                rows={2}
                value={input}
                disabled={status.data?.enabled === false}
                placeholder="For example: which events are over budget?"
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    void ask(input);
                  }
                }}
              />
            )}
          </Field>
          <div className="spread">
            <Button variant="ghost" disabled={messages.length === 0 || busy} onClick={() => setMessages([])}>
              Clear
            </Button>
            <Button type="submit" variant="primary" disabled={busy || !input.trim() || status.data?.enabled === false}>
              {busy ? "Answering…" : "Ask"}
            </Button>
          </div>
        </form>
      }
    >
      {status.data?.enabled === false && (
        <p className="notice">Questions aren’t set up for this workspace yet. An admin can turn them on by adding an Anthropic API key to the server.</p>
      )}
      {messages.length === 0 ? (
        <div className="stack-sm">
          <span className="small muted">Try asking</span>
          {SUGGESTIONS.map((s) => (
            <Button key={s} variant="secondary" disabled={status.data?.enabled === false} onClick={() => void ask(s)}>
              {s}
            </Button>
          ))}
        </div>
      ) : (
        <div className="chat-log" aria-live="polite">
          {messages.map((m, i) => (
            <div key={i} className="chat-msg" data-role={m.role}>
              {m.role === "assistant" ? m.content ? <Markdown text={m.content} /> : <span className="muted">Thinking…</span> : m.content}
            </div>
          ))}
        </div>
      )}
      {error && <p role="alert" className="field-error">{error}</p>}
    </Dialog>
  );
}
