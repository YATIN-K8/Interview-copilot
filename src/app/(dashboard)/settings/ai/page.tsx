"use client";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import {personalLiveMinutes,practiceMinutes,includedMinutes} from "@/lib/ai/allowances";
import { ShieldCheck } from "lucide-react";

const choices = {
  groq: ["Groq", "openai/gpt-oss-120b"],
  openai: ["OpenAI", "gpt-4o-mini"],
  gemini: ["Google Gemini", "gemini-2.5-flash"],
  litellm: ["LiteLLM", ""],
} as const;
type Provider = keyof typeof choices;
type Settings = {
  gateways: string[];
  connection: {
    provider: Provider;
    model: string;
    gateway?: string;
    live: boolean;
    speech: boolean;
  } | null;
};
async function request(method: string, body?: unknown) {
  const result = await fetch("/api/settings/ai", {
    method,
    cache: "no-store",
    headers: { "Content-Type": "application/json", "x-antifirm-settings": "1" },
    body: JSON.stringify(body),
  });
  const data = await result.json();
  if (!result.ok) throw Error(data.error || "Connection unavailable.");
  return data;
}
export default function Models() {
  const [data, setData] = useState<Settings>();
  const [provider, setProvider] = useState<Provider>("groq");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  useEffect(() => {
    let active = true;
    request("GET")
      .then((d: Settings) => {
        if (active) {
          setData(d);
          setProvider(d.connection?.provider ?? "groq");
        }
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, []);
  async function submit(form?: HTMLFormElement) {
    setBusy(true);
    setNotice("");
    setError("");
    try {
      if (form) {
        const fields = new FormData(form);
        (form.elements.namedItem("key") as HTMLInputElement).value = "";
        const saved = await request("PUT", {
          provider,
          key: fields.get("key"),
          model: fields.get("model"),
          gateway: fields.get("gateway") ?? undefined,
          live: fields.has("live"),
          speech: fields.has("speech"),
        });
        setData(saved);
        setNotice("Connection verified and saved.");
      } else {
        await request("DELETE");
        setData((old) => old && { ...old, connection: null });
        setNotice("Personal key removed. Antifirm AI is active.");
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Connection unavailable.");
    } finally {
      setBusy(false);
    }
  }
  const c = data?.connection;
  const selected = c?.provider === provider ? c : null;
  const select =
    "mt-2 h-10 w-full rounded-md border bg-background px-3 text-sm";
  return (
    <div className="max-w-2xl space-y-5">
      <h1 className="text-2xl font-semibold">AI models</h1>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="text-sm">
          {notice}
        </p>
      )}
      {!data && !error && <p role="status">Loading connection…</p>}
      {data && (
        <>
          <Card>
            <CardHeader>
              <CardTitle className="break-words text-lg">
                {c ? choices[c.provider][0] + " · " + c.model : "Antifirm AI"}
              </CardTitle>
              <CardDescription>
                {c
                  ? "Your personal account pays for supported requests."
                  : "Using your included allowance. Connect a personal provider at any time."}
              </CardDescription>
              <p className="text-sm">
                Practice up to {practiceMinutes(!!c)} minutes · Live interviews up to {c?.live ? personalLiveMinutes : includedMinutes} minutes
              </p>
              <p className="text-sm text-muted-foreground">
                Both allowances include detailed reports based on the answers given.
                Connect a key for longer practice and enable live interviews to extend AI and video sessions.
                Provider charges and separate speech and storage limits may apply.
              </p>
              {c?.gateway && <p className="break-all text-sm">{c.gateway}</p>}
              {c?.live && <p className="text-sm">Live interviews and reports enabled</p>}
              {c?.speech && (
                <p className="text-sm">Personal Groq speech enabled</p>
              )}
            </CardHeader>
            {c && (
              <CardContent>
                <Button
                  disabled={busy}
                  variant="outline"
                  onClick={() => {
                    if (
                      window.confirm(
                        "Delete your saved key and return to Antifirm AI?",
                      )
                    )
                      void submit();
                  }}
                >
                  Disconnect
                </Button>
              </CardContent>
            )}
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">
                {c ? "Replace connection" : "Connect a provider"}
              </CardTitle>
              <CardDescription>
                For your account only. Your provider receives practice answers,
                interview briefs, résumés and transcripts when used for
                generation or scoring. Only send data you have permission to
                share.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form
                autoComplete="off"
                onSubmit={(e) => {
                  e.preventDefault();
                  void submit(e.currentTarget);
                }}
              >
                <fieldset disabled={busy} className="min-w-0 space-y-4 text-sm">
                  <label className="block">
                    Provider
                    <select
                      className={select}
                      value={provider}
                      onChange={(e) => {
                        setProvider(e.target.value as Provider);
                        setNotice("");
                        setError("");
                      }}
                    >
                      {Object.entries(choices).map(([id, [label]]) => (
                        <option key={id} value={id}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </label>
                  {provider === "litellm" && !data.gateways.length ? (
                    <p role="status">
                      No approved gateways yet. Ask your administrator to
                      register your LiteLLM HTTPS address.
                    </p>
                  ) : (
                    <div
                      key={provider + (c?.model ?? "")}
                      className="space-y-4"
                    >
                      {provider === "litellm" && (
                        <label className="block">
                          Approved gateway
                          <select
                            name="gateway"
                            className={select}
                            required
                            defaultValue={selected?.gateway ?? ""}
                          >
                            <option value="">Choose gateway</option>
                            {data.gateways.map((g) => (
                              <option key={g}>{g}</option>
                            ))}
                          </select>
                        </label>
                      )}
                      <label className="block">
                        Model ID
                        <Input
                          className="mt-2"
                          name="model"
                          required
                          maxLength={120}
                          defaultValue={selected?.model ?? choices[provider][1]}
                        />
                      </label>
                      <label className="block">
                        {provider === "litellm"
                          ? "Gateway virtual key"
                          : "API key"}
                        <Input
                          className="mt-2"
                          type="password"
                          autoComplete="new-password"
                          spellCheck={false}
                          name="key"
                          required
                          minLength={12}
                          maxLength={2048}
                        />
                      </label>
                      <label className="flex items-start gap-2">
                        <input type="checkbox" className="mt-1" name="live" defaultChecked={selected?.live}/>
                        Use my provider for new AI and human interviews, follow-ups and reports. Invited candidates can consume my credits. Only enable this with permission to share interview data.
                      </label>
                      {provider === "groq" && (
                        <label className="flex items-start gap-2">
                          <input
                            className="mt-1"
                            type="checkbox"
                            name="speech"
                            defaultChecked={selected?.speech}
                          />
                          Use Groq for practice speech and transcription, plus live interview audio when enabled above.
                        </label>
                      )}
                      <p className="flex gap-2 text-muted-foreground">
                        <ShieldCheck className="size-5 shrink-0" />
                        Keys are encrypted on the server and never displayed
                        again. Testing sends a short prompt and may use provider
                        credits.
                      </p>
                      <Button type="submit">
                        {busy ? "Please wait…" : "Test and save"}
                      </Button>
                    </div>
                  )}
                </fieldset>
              </form>
            </CardContent>
          </Card>
          <p className="text-sm text-muted-foreground">
            Other providers use Antifirm for speech. Disconnecting or replacing a key interrupts linked interviews and pending reports.
            Session, storage and rate limits still apply.
          </p>
        </>
      )}
    </div>
  );
}
