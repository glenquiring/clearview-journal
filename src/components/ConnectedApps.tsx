// Path: src/components/ConnectedApps.tsx   Change type: REPLACEMENT
// Settings → Connected apps: the apps you have allowed to read your tasks, when they
// last did, a switch that lets each one add, edit and complete tasks, and a button to remove it.
import { useCallback, useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { lastUsedLabel } from "../lib/connections";

interface App {
  clientId: string;
  name: string;
  grantedAt: string;
  lastUsed: string | null;
  canWrite: boolean;
}

export default function ConnectedApps() {
  const [apps, setApps] = useState<App[] | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data: grants, error } = await supabase.auth.oauth.listGrants();
    // Before the sign-in server is switched on there is nothing to list.
    if (error || !grants) return setApps([]);
    const { data: calls } = await supabase
      .from("mcp_calls")
      .select("client_id,called_at")
      .order("called_at", { ascending: false })
      .limit(200);
    const { data: switches } = await supabase.from("mcp_permissions").select("client_id,can_write");
    setApps(
      grants.map((grant) => ({
        clientId: grant.client.id,
        name: grant.client.name?.trim() || "An app",
        grantedAt: grant.granted_at,
        lastUsed: calls?.find((call) => call.client_id === grant.client.id)?.called_at ?? null,
        canWrite: switches?.find((row) => row.client_id === grant.client.id)?.can_write === true,
      })),
    );
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // The switch is off until you turn it on, and only you, signed in here, can change it.
  const setCanWrite = async (app: App, canWrite: boolean) => {
    setApps((list) => list?.map((item) => (item.clientId === app.clientId ? { ...item, canWrite } : item)) ?? list);
    const { error } = await supabase
      .from("mcp_permissions")
      .upsert({ client_id: app.clientId, can_write: canWrite }, { onConflict: "user_id,client_id" });
    if (error) {
      setNote("That change could not be saved. Please try again.");
      void load();
      return;
    }
    setNote(canWrite ? `${app.name} can now add and edit tasks, and mark them done or open.` : `${app.name} can read your tasks, and nothing more.`);
  };

  const remove = async (app: App) => {
    const { error } = await supabase.auth.oauth.revokeGrant({ clientId: app.clientId });
    if (!error) await supabase.from("mcp_permissions").delete().eq("client_id", app.clientId);
    setConfirming(null);
    setNote(error ? `${app.name} could not be removed. Please try again.` : `${app.name} can no longer read your tasks.`);
    void load();
  };

  return (
    <section aria-labelledby="apps-h">
      <h2 id="apps-h">Connected apps</h2>
      <p className="muted small">
        Apps you have allowed to read your tasks. An app can add or edit tasks and mark them done only if you switch
        that on here. None can delete a task, or see your calendar, time, expenses or documents.
      </p>
      {apps === null ? (
        <p className="muted">Loading…</p>
      ) : apps.length === 0 ? (
        <div className="card pad muted">No apps are connected.</div>
      ) : (
        <ul className="card list">
          {apps.map((app) => (
            <li key={app.clientId} className="row app-row">
              <span className="grow">
                <strong>{app.name}</strong>
                <span className="muted small app-meta">
                  Allowed {new Date(app.grantedAt).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}
                  {" · "}
                  {lastUsedLabel(app.lastUsed)}
                </span>
              </span>
              <label className="check-row app-switch">
                <input type="checkbox" checked={app.canWrite} onChange={(e) => void setCanWrite(app, e.target.checked)} />
                <span>Allow adding, editing and completing tasks</span>
              </label>
              {confirming === app.clientId ? (
                <>
                  <button className="btn" onClick={() => setConfirming(null)}>
                    Keep
                  </button>
                  <button className="btn danger" onClick={() => void remove(app)}>
                    Remove {app.name}
                  </button>
                </>
              ) : (
                <button className="btn" onClick={() => setConfirming(app.clientId)}>
                  Remove access
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {note && (
        <p className="muted small note" role="status">
          {note}
        </p>
      )}
    </section>
  );
}
