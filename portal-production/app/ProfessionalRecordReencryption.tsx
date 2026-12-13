"use client";

import { useEffect, useState, type FormEvent } from "react";
import { portalRequest, PortalRequestError } from "./portal-client";

// Troca para a chave própria dos registros. Só aparece quando a chave está
// configurada no servidor e ainda falta algum item. O servidor só devolve
// contagens. Ver CONTINUIDADE.md antes de mexer.

type Counts = Record<
  "entries" | "entry_thought_reviews" | "patient_map_draft_fields" | "patient_map_shares" | "patient_notices",
  number
>;
type Result = { converted: Counts; remaining: Counts; done: boolean };
type Status = { configured: boolean; remaining: number };

const sum = (counts: Counts) => Object.values(counts).reduce((total, count) => total + count, 0);

export function ProfessionalRecordReencryption({ csrf }: { csrf: string }) {
  const [status, setStatus] = useState<Status | null>(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  useEffect(() => {
    let active = true;
    portalRequest<Status>("/professional/maintenance/record-reencryption")
      .then((result) => { if (active) setStatus(result); })
      .catch(() => { if (active) setStatus(null); });
    return () => { active = false; };
  }, []);

  async function reencrypt(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const totp = String(new FormData(form).get("totp") ?? "").replace(/[\s-]/gu, "");
    setBusy(true);
    setFeedback(null);
    try {
      const result = await portalRequest<Result>(
        "/professional/maintenance/record-reencryption",
        { method: "POST", body: JSON.stringify({ totp }) },
        csrf,
      );
      form.reset();
      const converted = sum(result.converted);
      const remaining = sum(result.remaining);
      setFeedback({
        tone: "success",
        text: result.done
          ? `Pronto. ${converted} ${converted === 1 ? "item passou" : "itens passaram"} para a chave nova e não falta nenhum.`
          : `${converted} ${converted === 1 ? "item passou" : "itens passaram"} para a chave nova. Ainda ${remaining === 1 ? "falta 1" : `faltam ${remaining}`}: espere o número do autenticador mudar e repita. Se o número não diminuir, pare e avise.`,
      });
    } catch (error) {
      setFeedback({
        tone: "error",
        text: error instanceof PortalRequestError ? error.message : "Não foi possível concluir. Nada foi apagado.",
      });
    } finally {
      setBusy(false);
    }
  }

  if (!feedback && (!status?.configured || status.remaining === 0)) return null;

  return (
    <section className="professional-mfa-transfer professional-record-encryption" aria-labelledby="professional-record-reencryption-title">
      <div className="professional-mfa-transfer-copy">
        <p className="mfa-status-line"><span aria-hidden="true" /> Manutenção de uso único</p>
        <h3 id="professional-record-reencryption-title">Passar os textos para a chave nova</h3>
        <p>
          Os textos dos pacientes (registros, revisões, Meu mapa e avisos)
          passam a depender só da chave que você guardou. Nada muda na tela, nas
          datas ou na ordem, e nada é apagado.
        </p>
        <p className="professional-mfa-transfer-safety">
          Use só depois de guardar a chave nova fora do sistema. Pode repetir sem risco.
        </p>
      </div>
      <form className="stack" onSubmit={reencrypt} aria-busy={busy}>
        <label className="field">
          <span>Código atual do autenticador</span>
          <input
            name="totp"
            inputMode="numeric"
            autoComplete="one-time-code"
            autoCapitalize="none"
            spellCheck={false}
            maxLength={12}
            required
          />
          <small>Se acabou de usar um código, espere o número mudar.</small>
        </label>
        <button className="primary-button" disabled={busy}>
          {busy ? "Passando…" : "Passar para a chave nova"}
        </button>
      </form>
      {feedback ? (
        <div className={`notice notice-${feedback.tone}`} role={feedback.tone === "error" ? "alert" : "status"}>
          {feedback.text}
        </div>
      ) : null}
    </section>
  );
}
