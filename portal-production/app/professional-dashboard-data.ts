import { type ThoughtReview } from "./thought-review.ts";

export type ProfessionalArea = "records" | "accesses" | "invitations";
export type PatientSort = "unread" | "recent" | "alphabetical";
export type EntryViewFilter = "all" | "unread" | "viewed";
export type InvitationStatus = "active" | "used" | "expired" | "revoked";
export type PatientAccessStatus = "active" | "revoked";

export type PatientSummary = {
  patient_id: string;
  patient_name: string;
  shared_count: number;
  private_count: number;
  unread_count: number;
  shared_map_count: number;
  unread_map_count: number;
  latest_shared_at: string | null;
  latest_map_shared_at: string | null;
};

export type SharedPatientMapAnswer = {
  item_id: string;
  item_title: string;
  section_title: string;
  response_key: string | null;
  response_label: string | null;
  note: string;
};

export type SharedPatientMap = {
  map_id: string;
  map_title: string;
  map_description: string;
  answers: SharedPatientMapAnswer[];
  shared_at: string;
  viewed_at: string | null;
  is_unread: number;
  /** A cópia existe, mas o servidor não conseguiu abrir a cifra. */
  content_unavailable?: true;
};

export type SharedEntry = {
  id: string;
  title: string;
  happened: string;
  body: string;
  thoughts: string;
  urge: string;
  emotion: string;
  intensity: number;
  message: string;
  created_at: string;
  updated_at: string;
  shared_at: string;
  viewed_at: string | null;
  is_unread: number;
  thought_review: ThoughtReview | null;
};

export type PatientAccess = {
  patient_id: string;
  patient_name: string;
  access_status: PatientAccessStatus;
  created_at: string;
  revoked_at: string | null;
  last_login_at: string | null;
  shared_count: number;
};

/** Paciente que trocou o nome e Mateus ainda não marcou como visto. */
export type PatientNameChange = {
  patient_id: string;
  patient_name: string;
  previous_patient_name: string;
  name_changed_at: string;
};

export type Invitation = {
  id: string;
  expires_at: string;
  created_at: string;
  used_at: string | null;
  revoked_at: string | null;
  status: InvitationStatus;
};

const collator = new Intl.Collator("pt-BR", {
  sensitivity: "base",
  usage: "sort",
});

export function displayedPatientName(name: string): string {
  const normalized = name.trim();
  return normalized || "Paciente";
}

/** Distinguish equal displayed names using account identity, never an invitation. */
export function patientAccountReference(
  patient: Pick<PatientSummary, "patient_id" | "patient_name">,
  patients: Array<Pick<PatientSummary, "patient_id" | "patient_name">>,
): string | null {
  const name = normalizePatientSearch(displayedPatientName(patient.patient_name));
  const matches = patients.filter((candidate) =>
    normalizePatientSearch(displayedPatientName(candidate.patient_name)) === name,
  );
  if (!matches.some((candidate) => candidate.patient_id !== patient.patient_id)) return null;
  let length = Math.min(8, patient.patient_id.length);
  while (length < patient.patient_id.length && matches.some((candidate) =>
    candidate.patient_id !== patient.patient_id &&
    candidate.patient_id.slice(-length) === patient.patient_id.slice(-length),
  )) length += 1;
  return patient.patient_id.slice(-length);
}

export type SharedReadingItem = { shared_at: string; is_unread: number };

/** Keep the item being read in place until its disclosure is deliberately closed. */
export function orderSharedByReading<T extends SharedReadingItem>(
  items: T[],
  identify: (item: T) => string,
  readingIds: ReadonlySet<string> = new Set(),
): T[] {
  return [...items].sort((first, second) => {
    const firstPending = Boolean(first.is_unread) || readingIds.has(identify(first));
    const secondPending = Boolean(second.is_unread) || readingIds.has(identify(second));
    if (firstPending !== secondPending) return firstPending ? -1 : 1;
    const dateDifference = new Date(second.shared_at).getTime() - new Date(first.shared_at).getTime();
    return dateDifference || identify(first).localeCompare(identify(second));
  });
}

export function splitSharedByReading<T extends SharedReadingItem>(
  items: T[],
  identify: (item: T) => string,
  readingIds: ReadonlySet<string> = new Set(),
): { pending: T[]; viewed: T[]; concludedInPlace: number } {
  const pending: T[] = [];
  const viewed: T[] = [];
  let concludedInPlace = 0;
  for (const item of items) {
    const held = readingIds.has(identify(item));
    if (item.is_unread || held) {
      pending.push(item);
      if (!item.is_unread && held) concludedInPlace += 1;
    } else viewed.push(item);
  }
  return { pending, viewed, concludedInPlace };
}

export function normalizePatientSearch(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/gu, "")
    .toLocaleLowerCase("pt-BR")
    .trim();
}

export function filterAndSortPatients(
  patients: PatientSummary[],
  query: string,
  sort: PatientSort,
): PatientSummary[] {
  const normalizedQuery = normalizePatientSearch(query);
  return patients
    .filter((patient) =>
      normalizedQuery
        ? normalizePatientSearch(displayedPatientName(patient.patient_name)).includes(
            normalizedQuery,
          )
        : true,
    )
    .sort((first, second) => {
      if (sort === "alphabetical") {
        const nameComparison = collator.compare(
          displayedPatientName(first.patient_name),
          displayedPatientName(second.patient_name),
        );
        if (nameComparison !== 0) return nameComparison;
      } else {
        if (sort === "unread") {
          const unreadComparison =
            second.unread_count + (second.unread_map_count ?? 0) -
            (first.unread_count + (first.unread_map_count ?? 0));
          if (unreadComparison !== 0) return unreadComparison;
        }
        const firstLatest = [first.latest_shared_at, first.latest_map_shared_at ?? null]
          .filter(Boolean)
          .reduce((latest, value) => Math.max(latest, new Date(value!).getTime()), 0);
        const secondLatest = [second.latest_shared_at, second.latest_map_shared_at ?? null]
          .filter(Boolean)
          .reduce((latest, value) => Math.max(latest, new Date(value!).getTime()), 0);
        const dateComparison =
          secondLatest - firstLatest;
        if (dateComparison !== 0) return dateComparison;
      }
      return first.patient_id.localeCompare(second.patient_id);
    });
}

export function latestPatientShareAt(
  patient: Pick<PatientSummary, "latest_shared_at" | "latest_map_shared_at">,
): string | null {
  return [patient.latest_shared_at, patient.latest_map_shared_at]
    .filter((value): value is string => Boolean(value))
    .reduce<string | null>((latest, value) => {
      if (!latest) return value;
      return new Date(value).getTime() > new Date(latest).getTime() ? value : latest;
    }, null);
}

export function filterPatientAccesses(
  patients: PatientAccess[],
  query: string,
): PatientAccess[] {
  const normalizedQuery = normalizePatientSearch(query);
  return patients
    .filter((patient) =>
      normalizedQuery
        ? normalizePatientSearch(displayedPatientName(patient.patient_name)).includes(
            normalizedQuery,
          )
        : true,
    )
    .sort((first, second) => {
      if (first.access_status !== second.access_status) {
        return first.access_status === "active" ? -1 : 1;
      }
      const nameComparison = collator.compare(
        displayedPatientName(first.patient_name),
        displayedPatientName(second.patient_name),
      );
      if (nameComparison !== 0) return nameComparison;
      return first.patient_id.localeCompare(second.patient_id);
    });
}

export function splitInvitations(invitations: Invitation[]): {
  active: Invitation[];
  history: Invitation[];
} {
  return {
    active: invitations.filter((invitation) => invitation.status === "active"),
    history: invitations.filter((invitation) => invitation.status !== "active"),
  };
}

export function invitationStatusLabel(status: InvitationStatus): string {
  const labels: Record<InvitationStatus, string> = {
    active: "Ativo",
    used: "Usado",
    expired: "Expirado",
    revoked: "Revogado",
  };
  return labels[status];
}

export function sharedCountLabel(count: number): string {
  return `${count} ${count === 1 ? "registro compartilhado" : "registros compartilhados"}`;
}

export function unreadCountLabel(count: number): string {
  if (count === 0) return "Tudo visto";
  return `${count} ${count === 1 ? "registro ainda não visto" : "registros ainda não vistos"}`;
}
