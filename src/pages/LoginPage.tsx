import { useState } from "react";
import { api, queryClient, useAction } from "../api.ts";
import { Button, Field, FormError, Input } from "../ui/controls.tsx";

const DEMO_EMAIL = "demo@fieldwork.test";
const DEMO_PASSWORD = "fieldwork";

export function LoginPage() {
  const [email, setEmail] = useState(DEMO_EMAIL);
  const [password, setPassword] = useState(DEMO_PASSWORD);
  const login = useAction(async () => {
    await api("/login", { body: { email, password } });
    queryClient.removeQueries({ predicate: (q) => q.queryKey[0] !== "/me" });
  });

  return (
    <main className="public stack">
      <h1>Sign in to Fieldwork</h1>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          login.mutate(undefined);
        }}
      >
        <Field label="Email">
          {(p) => <Input {...p} type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />}
        </Field>
        <Field label="Password">
          {(p) => (
            <Input
              {...p}
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          )}
        </Field>
        <FormError error={login.error} />
        <div>
          <Button type="submit" variant="primary" disabled={login.isPending}>
            {login.isPending ? "Signing in…" : "Sign in"}
          </Button>
        </div>
      </form>
      <p className="small muted">
        Demo account: {DEMO_EMAIL} / {DEMO_PASSWORD}
      </p>
    </main>
  );
}
