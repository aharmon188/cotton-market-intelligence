import { useEffect, useRef, useState } from "react";
import { LockKeyhole, Send, Sparkles } from "lucide-react";
import { config } from "../config";
import { redirectMismatch, restoreSession, signIn, signOut } from "../assistant/auth";
import type { MarketContext } from "../assistant/operations";

type Phase = "checking" | "signed-out" | "signed-in";

const heading = "Cotton market assistant";
const description = "Analyze Upland prices and explore field observations.";
const entryMessage = "Ask about price trends, regional changes, or themes in field observations. Results use the selected filters unless you specify otherwise.";
const suggestedPrompts = [
  "What is the Southeast price on the selected date?",
  "Which market had the largest price increase during the selected period?",
  "Summarize demand in the field observations for the selected period.",
];

function Chat({ context }: { context: MarketContext }) {
  const host = useRef<HTMLDivElement>(null);
  const current = useRef(context);
  current.current = context;
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    let assistant: HTMLElement | undefined;
    void (async () => {
      try {
        await Promise.all([
          import("@arcgis/ai-components/components/arcgis-assistant"),
          import("@arcgis/ai-components/components/arcgis-assistant-agent"),
        ]);
        const { createMarketAgent } = await import("../assistant/agent");
        if (!active || !host.current) return;
        const element = document.createElement("arcgis-assistant");
        const agent = document.createElement("arcgis-assistant-agent");
        agent.agent = createMarketAgent(() => current.current);
        element.alwaysUseAgentId = "cotton-market";
        element.heading = heading;
        element.description = description;
        element.entryMessage = entryMessage;
        element.suggestedPrompts = suggestedPrompts;
        element.appendChild(agent);
        host.current.replaceChildren(element);
        assistant = element;
      } catch (reason) {
        if (active) setError(`The ArcGIS assistant could not initialize: ${reason instanceof Error ? reason.message : String(reason)}`);
      }
    })();
    return () => { active = false; assistant?.remove(); };
  }, []);

  return <div className="assistant-chat-wrap">{error ? <p className="assistant-error" role="alert">{error}</p> : <div className="assistant-chat" ref={host}><p className="assistant-status">Loading ArcGIS assistant…</p></div>}</div>;
}

export default function MarketAssistant({ context }: { context: MarketContext }) {
  const [phase, setPhase] = useState<Phase>("checking");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    restoreSession().then(
      (signedIn) => { if (active) setPhase(signedIn ? "signed-in" : "signed-out"); },
      (reason: unknown) => { if (active) { setPhase("signed-out"); setError(reason instanceof Error ? reason.message : String(reason)); } },
    );
    return () => { active = false; };
  }, []);
  const handleSignIn = async () => {
    setError(""); setBusy(true);
    try { await signIn(); setPhase("signed-in"); }
    catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)); }
    finally { setBusy(false); }
  };
  return <div className="assistant-body">
    <p className="assistant-disclosure">Prompts are processed by Esri; do not enter credentials or sensitive information. Verify answers.</p>
    {phase === "checking" && <p className="assistant-status" role="status">Checking ArcGIS sign-in…</p>}
    {phase === "signed-out" && <div className="assistant-locked">
      <div className="assistant-preview" aria-hidden="true" inert>
        <div className="preview-heading"><Sparkles size={20} /><div><strong>{heading}</strong><p>{description}</p></div></div>
        <div className="preview-prompts">{suggestedPrompts.map((prompt) => <div key={prompt}>{prompt}</div>)}</div>
        <div className="preview-message">{entryMessage}</div>
        <div className="preview-input"><span>Type your message here...</span><Send size={16} /></div>
      </div>
      <div className="assistant-overlay">
      <div className="assistant-gate">
      <span className="assistant-lock-icon"><LockKeyhole size={21} aria-hidden="true" /></span>
      <strong>Sign in to use the assistant</strong>
      <p>Chat is for members of the designated ArcGIS organization with the Use AI assistants privilege. Public map and dashboard access do not require sign-in.</p>
      {redirectMismatch() ? <p>Open the <a href={config.hostedAppUrl}>hosted application</a> or <a href={config.developmentRedirectOrigin}>localhost:5173</a> before signing in.</p> : <button onClick={handleSignIn} disabled={busy}>{busy ? "Signing in…" : "Sign in with ArcGIS"}</button>}
      {error && <p className="assistant-error" role="alert">{error}</p>}
      <p>ArcGIS organization AI and beta settings must also allow access.</p>
      </div>
      </div>
    </div>}
    {phase === "signed-in" && <><div className="assistant-session"><span>ArcGIS organization member</span><button onClick={() => { signOut(); setError(""); setPhase("signed-out"); }}>Sign out</button></div><Chat context={context} /></>}
  </div>;
}
