"use client";

import { useState, type FormEvent } from "react";
import { portalRequest, PortalRequestError } from "./portal-client";

// Etapa 2 da criptografia: botão de uso único para cifrar os textos antigos.
// O servidor só devolve contagens. Pode ser removido junto com a rota depois
// que "faltam" chegar a zero (ver CONTINUIDADE.md).

type ConversionCounts = Record<
  "entries" | "entry_thought_reviews" | "patient_map_draft_fields" | "patient_map_shares" | "patient_notices",
  number
>;
type ConversionResult = { converted: ConversionCounts; remaining: ConversionCounts; done: boolean };

const sum = (counts: ConversionCounts) => Object.values(counts).reduce((total, count) => total + count, 0);

export function ProfessionalRecordEncryption({ csrf }: { csrf: string }) {
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  async function convert(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const totp = String(new FormData(form).get("totp") ?? "").replace(/[\s-]/gu, "");
    setBusy(true);
    setFeedback(null);
    try {
      const result = await portalRequest<ConversionResult>(
        "/professional/maintenance/record-encryption",
        { method: "POST", body: JSON.stringify({ totp }) },
        csrf,
      );
      form.reset();
      const converted = sum(result.converted);
      const remaining = sum(result.remaining);
      setFeedback({
        tone: "success",
        text: result.done
          ? `Pronto. ${converted} ${converted === 1 ? "item foi protegido" : "itens foram protegidos"} agora e não falta nenhum.`
          : `${converted} ${converted === 1 ? "item foi protegido" : "itens foram protegidos"}. Ainda ${remaining === 1 ? "falta 1" : `faltam ${remaining}`}: espere o número do autenticador mudar e repita.`,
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

  return (
    <section className="professional-mfa-transfer professional-record-encryption" aria-labelledby="professional-record-encryption-title">
      <div className="professional-mfa-transfer-copy">
        <p className="mfa-status-line"><span aria-hidden="true" /> Manutenção de uso único</p>
        <h3 id="professional-record-encryption-title">Proteger textos antigos</h3>
        <p>
          Os textos gravados antes da proteção (registros, revisões, Meu mapa e
          avisos) passam a ficar cifrados no banco. Nada muda na tela, nas datas
          ou na ordem, e nada é apagado.
        </p>
        <p className="professional-mfa-transfer-safety">
          Use só depois da atualização do banco combinada. Pode repetir sem risco.
        </p>
      </div>
      <form className="stack" onSubmit={convert} aria-busy={busy}>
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
          {busy ? "Protegendo…" : "Proteger textos antigos"}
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
