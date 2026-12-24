// Path: src/views/ConsentView.tsx   Change type: REPLACEMENT
// The page Supabase sends you to when an app such as Claude asks to connect to the journal.
// It shows who is asking and where you will be sent, and takes your yes or no.
// Reached at /oauth/consent?authorization_id=…, after sign-in.
import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { isLoopbackHost, isTrustedReturn, returnHost } from "../lib/connections";

interface Request {
  clientName: string;
  redirectUri: string;
}

type State = { step: "loading" } | { step: "ask"; request: Request } | { step: "leaving" } | { step: "problem"; message: string };

const EXPIRED = "This request to connect has expired or isn't valid. Go back to the app that sent you here and start again.";

export default function ConsentView({ email }: { email: string }) {
  const authorizationId = new URLSearchParams(window.location.search).get("authorization_id");
  const [state, setState] = useState<State>({ step: "loading" });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!authorizationId) {
      setState({ step: "problem", message: EXPIRED });
      return;
    }
    let live = true;
    void supabase.auth.oauth.getAuthorizationDetails(authorizationId).then(({ data, error }) => {
      if (!live) return;
      if (error || !data) return setState({ step: "problem", message: EXPIRED });
      // Already allowed earlier: Supabase sends you straight on.
      if ("redirect_url" in data) {
        setState({ step: "leaving" });
        window.location.replace(data.redirect_url);
        return;
      }
      setState({ step: "ask", request: { clientName: data.client?.name?.trim() || "An app", redirectUri: data.redirect_uri } });
    });
    return () => {
      live = false;
    };
  }, [authorizationId]);

  const decide = async (allow: boolean) => {
    if (!authorizationId) return;
    setBusy(true);
    const options = { skipBrowserRedirect: true };
    const { data, error } = allow
      ? await supabase.auth.oauth.approveAuthorization(authorizationId, options)
      : await supabase.auth.oauth.denyAuthorization(authorizationId, options);
    if (error || !data?.redirect_url) {
      setBusy(false);
      setState({ step: "problem", message: EXPIRED });
      return;
    }
    setState({ step: "leaving" });
    window.location.assign(data.redirect_url);
  };

  if (state.step === "loading") return <main className="center-page muted">Checking the request…</main>;
  if (state.step === "leaving") return <main className="center-page muted">Sending you back…</main>;
  if (state.step === "problem") {
    return (
      <main className="center-page">
        <div className="card login consent">
          <h1>ClearView Journal</h1>
          <p role="alert">{state.message}</p>
          <a className="btn" href="/">
            Open the journal
          </a>
        </div>
      </main>
    );
  }

  const { clientName, redirectUri } = state.request;
  const host = returnHost(redirectUri);
  return (
    <main className="center-page">
      <div className="card login consent">
        <h1>Connect {clientName} to ClearView Journal?</h1>
        <p className="muted">Signed in as {email}</p>

        <h2>It will be able to</h2>
        <ul>
          <li>Read your tasks: title, area, priority, due date, purposes, parts of your job, activities and notes</li>
        </ul>
        <h2>Only if you switch it on later, in Settings</h2>
        <ul>
          <li>Add and edit tasks, and mark tasks done or open again</li>
        </ul>
        <h2>It will never be able to</h2>
        <ul>
          <li>Delete a task</li>
          <li>See your calendar, time journal, calls and visits, expenses or documents</li>
        </ul>

        <p>
          After you choose, you will be sent to <strong>{host}</strong>.
        </p>
        {!isTrustedReturn(redirectUri) && (
          <p className="consent-warning" role="alert">
            {isLoopbackHost(redirectUri)
              ? "That address is a program on the computer you are using now, not claude.ai. Allow it only if you started this yourself, just now, on this computer."
              : "That address is not claude.ai. Allow it only if you started this yourself and you know who runs that address."}
          </p>
        )}

        <div className="consent-actions">
          <button className="btn" disabled={busy} onClick={() => void decide(false)}>
            Don't allow
          </button>
          <button className="btn primary" disabled={busy} onClick={() => void decide(true)}>
            Allow
          </button>
        </div>
        <p className="muted small">You can remove this at any time in Settings, under Connected apps.</p>
      </div>
    </main>
  );
}
