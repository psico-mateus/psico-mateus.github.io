type PatientRecordActionProps = {
  hasDraft: boolean;
  onRecord: () => void;
};

// The home has one primary action. The other areas stay one tap away in the
// patient navigation and are described in "Como usar esta área".
export function PatientRecordAction({ hasDraft, onRecord }: PatientRecordActionProps) {
  return (
    <button className="patient-home-record" type="button" onClick={onRecord}>
      <svg className="patient-home-record-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M14 2H5a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" /><path d="M14 2v6h6M7 12h5M7 16h3M15 17l5-5 2 2-5 5-3 1z" />
      </svg>
      <span className="patient-home-record-copy">
        <strong>{hasDraft ? "Continuar registro" : "Registrar algo"}</strong>
        <span>{hasDraft ? "Retome o que escreveu nesta sessão. Ainda não foi salvo na conta." : "Guardar uma situação, emoção ou dúvida."}</span>
      </span>
      <svg className="patient-home-record-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m9 5 7 7-7 7" /></svg>
    </button>
  );
}
