import { ContactInitials } from "../tasks/task-fields";
import type { ClientClassification } from "./client-form";
import { EmailLink, PhoneLink } from "../contact-links";

const GROUP_LABELS: Record<string, string> = {
  ukininkai: "Ūkininkai",
  miskininkai: "Miškininkai",
  gyvenamasis: "Gyvenamasis NT",
  vystytojai: "NT vystytojai",
  investuotojai: "Investuotojai",
  verslo: "Verslo / komercinis NT",
};

const FIELD_LABELS: Record<string, string> = {
  city: "Miestas",
  district: "Rajonas",
  village: "Kaimas",
  price_min: "Kaina nuo (€)",
  price_max: "Kaina iki (€)",
  area_min: "Plotas nuo (arai)",
  area_max: "Plotas iki (arai)",
  sqm_min: "Kvadratūra nuo (m²)",
  sqm_max: "Kvadratūra iki (m²)",
  land_type: "Žemės tipas",
  purpose: "Paskirtis / tikslas",
  species: "Mediena",
  forest_age: "Miško amžius",
  property_types: "Objekto tipas",
  finishing: "Įrengimas",
  develops: "Ką vysto",
  looking_for: "Ko ieško",
  project_residential: "Projekto tipas (gyvenamasis)",
  project_commercial: "Projekto tipas (komercinis)",
  invest_in: "Į ką investuoja",
  deal_type: "Pirkimui ar nuomai",
  object_type: "Objekto tipas",
  needed_for: "Kam reikalingas",
};

function formatClassificationValue(value: unknown) {
  if (Array.isArray(value)) return value.join(", ");
  if (typeof value === "number") return value.toLocaleString("lt-LT");
  return String(value);
}

export type ClientViewData = {
  first_name: string | null;
  last_name: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  company_name: string | null;
  position: string | null;
  birthday: string | null;
  comment: string | null;
  client_types: string[] | null;
  groups: string[] | null;
  classification: ClientClassification | null;
};

export function clientDisplayName(client: {
  first_name: string | null;
  last_name: string | null;
  company_name: string | null;
}) {
  return (
    [client.first_name, client.last_name].filter(Boolean).join(" ") ||
    client.company_name ||
    "Be pavadinimo"
  );
}

function VystytojaiProjectsSummary({
  projects,
}: {
  projects: Record<string, unknown>[];
}) {
  if (!projects || projects.length === 0) return null;

  return (
    <div className="card p-5">
      <p className="mb-3 text-sm font-semibold text-navy-950">
        Klasifikacija: NT vystytojai
      </p>
      <div className="space-y-4">
        {projects.map((project, index) => {
          const entries = Object.entries(project).filter(
            ([, value]) =>
              value != null && !(Array.isArray(value) && value.length === 0),
          );
          if (entries.length === 0) return null;

          return (
            <div
              key={index}
              className="rounded-xl border border-navy-900/10 p-4"
            >
              <p className="mb-2 text-xs font-semibold text-navy-950/60">
                Projektas {index + 1}
              </p>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-3">
                {entries.map(([key, value]) => (
                  <div key={key}>
                    <dt className="text-xs text-navy-950/50">
                      {FIELD_LABELS[key] ?? key}
                    </dt>
                    <dd className="font-medium text-navy-950">
                      {formatClassificationValue(value)}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function ClassificationSummary({
  classification,
}: {
  classification: ClientClassification | null;
}) {
  if (!classification || Object.keys(classification).length === 0) {
    return null;
  }

  const { vystytojai, ...rest } = classification;

  return (
    <div className="space-y-4">
      {vystytojai?.projects && (
        <VystytojaiProjectsSummary
          projects={vystytojai.projects as Record<string, unknown>[]}
        />
      )}

      {Object.entries(rest).map(([group, data]) => {
        if (!data || typeof data !== "object") return null;

        const entries = Object.entries(data as Record<string, unknown>).filter(
          ([, value]) =>
            value != null && !(Array.isArray(value) && value.length === 0),
        );
        if (entries.length === 0) return null;

        return (
          <div key={group} className="card p-5">
            <p className="mb-2 text-sm font-semibold text-navy-950">
              Klasifikacija: {GROUP_LABELS[group] ?? group}
            </p>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-3">
              {entries.map(([key, value]) => (
                <div key={key}>
                  <dt className="text-xs text-navy-950/50">
                    {FIELD_LABELS[key] ?? key}
                  </dt>
                  <dd className="font-medium text-navy-950">
                    {formatClassificationValue(value)}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        );
      })}
    </div>
  );
}

export function ClientView({
  client,
  photoUrl,
  shareHref,
}: {
  client: ClientViewData;
  photoUrl?: string | null;
  shareHref?: string;
}) {
  const name = clientDisplayName(client);

  return (
    <div className="space-y-6">
      <div className="card p-6">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <ContactInitials name={name} photoUrl={photoUrl} size={52} />
            <div className="min-w-0">
              <h1 className="truncate text-2xl font-extrabold tracking-tight text-navy-950">
                {name}
              </h1>
              {(client.company_name || client.position) && (
                <p className="mt-0.5 truncate text-navy-950/60">
                  {[client.company_name, client.position].filter(Boolean).join(" · ")}
                </p>
              )}
            </div>
          </div>

          {shareHref && (
            <a
              href={shareHref}
              target="_blank"
              rel="noreferrer"
              className="btn-secondary btn-sm shrink-0"
              title="Persiųsti kontaktą el. paštu"
            >
              ✉️ Siųsti
            </a>
          )}
        </div>

        {client.client_types && client.client_types.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-2">
            {client.client_types.map((t) => (
              <span key={t} className="badge bg-navy-100 text-navy-800">
                {t}
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="card grid grid-cols-2 gap-5 p-6 sm:grid-cols-3">
        <div>
          <p className="text-xs font-medium text-navy-950/50">Tel. nr.</p>
          <p className="font-semibold text-navy-950">
            {client.phone ? <PhoneLink phone={client.phone} /> : "—"}
          </p>
        </div>
        <div>
          <p className="text-xs font-medium text-navy-950/50">El. paštas</p>
          <p className="break-all font-semibold text-navy-950">
            {client.email ? <EmailLink email={client.email} /> : "—"}
          </p>
        </div>
        <div>
          <p className="text-xs font-medium text-navy-950/50">Adresas</p>
          <p className="font-semibold text-navy-950">
            {client.address ?? "—"}
          </p>
        </div>
        <div>
          <p className="text-xs font-medium text-navy-950/50">Gimtadienis</p>
          <p className="font-semibold text-navy-950">
            {client.birthday
              ? // A plain calendar date: shown as written, never shifted by a time zone.
                String(client.birthday).slice(0, 10)
              : "—"}
          </p>
        </div>
      </div>

      {client.groups && client.groups.length > 0 && (
        <div className="card p-6">
          <p className="mb-2 text-sm font-semibold text-navy-950">Grupės</p>
          <div className="flex flex-wrap gap-2">
            {client.groups.map((g) => (
              <span key={g} className="badge bg-navy-50 text-navy-700">
                {g}
              </span>
            ))}
          </div>
        </div>
      )}

      <ClassificationSummary classification={client.classification} />
    </div>
  );
}
