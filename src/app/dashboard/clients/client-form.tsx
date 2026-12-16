"use client";

import { useRef, useState } from "react";
import type { ActionResult } from "@/lib/action-result";
import { showToast } from "../toast";
import { findDuplicateClients, type DuplicateClient } from "./actions";
import { SuggestField } from "../listings/suggest-field";
import type { OrgMember } from "../get-org-members";
import { OrgMembersPicker } from "../org-members-picker";
import { AddressAutocomplete, type GeocodeResult } from "../address-autocomplete";
import { ContactPhotoField } from "../contact-photo";
import {
  LocationFields,
  RangeFields,
  SelectAllCheckboxGroup,
  PlainCheckboxGroup,
} from "./classification-fields";
import {
  CLIENT_TYPES,
  CLIENT_GROUPS,
  LAND_TYPES,
  FOREST_PURPOSES,
  TREE_SPECIES,
  FOREST_AGES,
  RESIDENTIAL_PROPERTY_TYPES,
  RESIDENTIAL_FINISHING,
  DEVELOPER_DEVELOPS,
  DEVELOPER_LOOKING_FOR,
  DEVELOPER_PROJECT_RESIDENTIAL,
  DEVELOPER_PROJECT_COMMERCIAL,
  INVESTOR_INVEST_IN,
  INVESTOR_PURPOSE,
  BUSINESS_DEAL_TYPES,
  BUSINESS_OBJECT_TYPES,
  BUSINESS_NEEDED_FOR,
} from "./client-constants";

type LocationValue = { city?: string; district?: string; village?: string; street?: string };

type Ranges = {
  price_min?: number | null;
  price_max?: number | null;
  area_min?: number | null;
  area_max?: number | null;
  sqm_min?: number | null;
  sqm_max?: number | null;
  price_per_are_min?: number | null;
  price_per_are_max?: number | null;
  price_per_sqm_min?: number | null;
  price_per_sqm_max?: number | null;
};

export type VystytojaiProject = LocationValue &
  Ranges & {
    develops?: string[] | null;
    looking_for?: string[] | null;
    project_residential?: string[] | null;
    project_commercial?: string[] | null;
  };

/** One investment type the contact is after, with its own parameters. */
export type InvestorTypeBlock = LocationValue &
  Ranges & {
    type: string;
    purpose?: string[] | null;
  };

export type ClientClassification = {
  ukininkai?: LocationValue &
    Ranges & {
      land_type?: string | null;
      /** Žemės naudingumo balas. */
      score_min?: number | null;
      score_max?: number | null;
    };
  miskininkai?: LocationValue &
    Ranges & {
      purpose?: string[] | null;
      species?: string[] | null;
      forest_age?: string | null;
    };
  gyvenamasis?: LocationValue &
    Ranges & {
      property_types?: string[] | null;
      finishing?: string[] | null;
    };
  vystytojai?: { projects?: VystytojaiProject[] };
  investuotojai?: LocationValue &
    Ranges & {
      invest_in?: string[] | null;
      purpose?: string[] | null;
      by_type?: InvestorTypeBlock[] | null;
    };
  verslo?: LocationValue &
    Ranges & {
      deal_type?: string | null;
      object_type?: string | null;
      needed_for?: string | null;
    };
};

export type ClientFormValues = {
  client_types?: string[] | null;
  first_name?: string | null;
  last_name?: string | null;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  company_name?: string | null;
  position?: string | null;
  birthday?: string | null;
  comment?: string | null;
  groups?: string[] | null;
  shared_with?: string[] | null;
  listing_ids?: string[] | null;
  classification?: ClientClassification | null;
};

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3 rounded-2xl border border-navy-900/10 bg-navy-50/60 p-4">
      <div>
        <p className="text-sm font-semibold text-navy-950">{title}</p>
        {hint && <p className="mt-0.5 text-xs text-navy-950/50">{hint}</p>}
      </div>
      {children}
    </section>
  );
}

/** The money and size ranges every classification block shares. */
function CommonRanges({
  prefix,
  values,
  withSqm = true,
}: {
  prefix: string;
  values?: Ranges;
  withSqm?: boolean;
}) {
  return (
    <>
      <RangeFields
        prefix={`${prefix}_price`}
        label="Kaina (€)"
        defaultMin={values?.price_min}
        defaultMax={values?.price_max}
      />
      <RangeFields
        prefix={`${prefix}_area`}
        label="Plotas (arai)"
        defaultMin={values?.area_min}
        defaultMax={values?.area_max}
      />
      {withSqm && (
        <RangeFields
          prefix={`${prefix}_sqm`}
          label="Kvadratūra (m²)"
          defaultMin={values?.sqm_min}
          defaultMax={values?.sqm_max}
        />
      )}
      <RangeFields
        prefix={`${prefix}_price_per_are`}
        label="Kaina už arą (€/a)"
        defaultMin={values?.price_per_are_min}
        defaultMax={values?.price_per_are_max}
      />
      <RangeFields
        prefix={`${prefix}_price_per_sqm`}
        label="Kaina už m² (€/m²)"
        defaultMin={values?.price_per_sqm_min}
        defaultMax={values?.price_per_sqm_max}
      />
    </>
  );
}

export function ClientForm({
  action,
  defaultValues,
  submitLabel,
  hiddenFields,
  orgMembers = [],
  listings = [],
  extraGroups = [],
  photo,
}: {
  // Returns { error } when the save is refused; on success it redirects.
  action: (formData: FormData) => ActionResult | void | Promise<ActionResult | void>;
  defaultValues?: ClientFormValues;
  submitLabel: string;
  hiddenFields?: { name: string; value: string }[];
  orgMembers?: OrgMember[];
  listings?: { id: string; label: string }[];
  /** Groups the agency added itself, on top of the built-in ones. */
  extraGroups?: string[];
  /** Only on an existing contact — a photo needs a record to belong to. */
  photo?: { contactId: string; orgId: string; name: string; url: string | null };
}) {
  const [groups, setGroups] = useState<string[]>(defaultValues?.groups ?? []);
  const [clientType, setClientType] = useState<string>(defaultValues?.client_types?.[0] ?? "");
  const [selectedListings, setSelectedListings] = useState<string[]>(defaultValues?.listing_ids ?? []);
  const [listingQuery, setListingQuery] = useState("");

  const formRef = useRef<HTMLFormElement>(null);
  const [nameError, setNameError] = useState(false);
  // Contacts already in the agency with the same phone or e-mail; checked
  // when the phone or e-mail field is left, not as a separate step.
  const [duplicates, setDuplicates] = useState<DuplicateClient[] | null>(null);
  const [checkedContact, setCheckedContact] = useState<string | null>(null);
  const editingClientId = hiddenFields?.find((f) => f.name === "client_id")?.value ?? null;

  const [address, setAddress] = useState(defaultValues?.address ?? "");

  function handleAddressSelect(result: GeocodeResult) {
    setAddress(result.label);
  }

  const c = defaultValues?.classification ?? {};

  const initialProjects = c.vystytojai?.projects ?? [];
  const [projects, setProjects] = useState<{ id: string; defaultValue: VystytojaiProject }[]>(
    initialProjects.map((p, i) => ({ id: `existing-${i}`, defaultValue: p })),
  );
  const [projectDevelops, setProjectDevelops] = useState<Record<string, string[]>>(
    Object.fromEntries(initialProjects.map((p, i) => [`existing-${i}`, p.develops ?? []])),
  );

  // Investors: every type they invest in gets its own block of parameters.
  const [investIn, setInvestIn] = useState<string[]>(c.investuotojai?.invest_in ?? []);
  const investorBlocks = c.investuotojai?.by_type ?? [];

  function addProject() {
    setProjects((prev) => [...prev, { id: `new-${crypto.randomUUID()}`, defaultValue: {} }]);
  }

  function removeProject(id: string) {
    setProjects((prev) => prev.filter((p) => p.id !== id));
    setProjectDevelops((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
  }

  function toggleGroup(g: string) {
    setGroups((prev) => (prev.includes(g) ? prev.filter((x) => x !== g) : [...prev, g]));
  }

  const isCompanyOrInstitution = clientType === "Įmonė" || clientType === "Institucija";
  const allGroups = Array.from(new Set([...CLIENT_GROUPS, ...extraGroups, ...groups]));
  const filteredListings = listingQuery.trim()
    ? listings.filter((l) => l.label.toLowerCase().includes(listingQuery.trim().toLowerCase()))
    : listings;

  // Guards against double-submit: a ref because it must block a second click
  // synchronously, before React has re-rendered with the button disabled.
  const submittingRef = useRef(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  function contactValues() {
    const data = formRef.current ? new FormData(formRef.current) : new FormData();
    const text = (name: string) => String(data.get(name) ?? "").trim();
    return {
      hasName: Boolean(text("first_name") || text("last_name") || text("company_name")),
      phone: text("phone"),
      email: text("email"),
    };
  }

  async function checkDuplicates() {
    const { phone, email } = contactValues();
    const contactKey = `${phone}|${email}`;
    if (!phone && !email) return;
    if (contactKey === checkedContact) return;
    setCheckedContact(contactKey);
    try {
      const found = await findDuplicateClients({ phone, email, excludeClientId: editingClientId });
      setDuplicates(found.length > 0 ? found : null);
    } catch {
      // Only a warning — never block saving the contact on it.
    }
  }

  async function guardedAction(formData: FormData) {
    if (submittingRef.current) return;
    const hasName = ["first_name", "last_name", "company_name"].some((name) =>
      String(formData.get(name) ?? "").trim(),
    );
    if (!hasName) {
      setNameError(true);
      showToast("Įrašyk kontakto vardą.", "error");
      return;
    }
    submittingRef.current = true;
    setIsSubmitting(true);
    try {
      // On success the action redirects to the contact's page; a refusal
      // comes back as { error } and the form stays as filled in.
      const result = await action(formData);
      if (result?.error) showToast(result.error, "error");
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  }

  // Enter moves to the next field instead of submitting — filling a contact
  // in is a straight run from the name to the comment.
  function handleEnter(e: React.KeyboardEvent<HTMLFormElement>) {
    if (e.key !== "Enter") return;
    const target = e.target as HTMLElement;
    if (!(target instanceof HTMLInputElement) || target.type === "checkbox" || target.type === "radio") {
      return;
    }
    e.preventDefault();

    const fields = Array.from(
      formRef.current?.querySelectorAll<HTMLElement>(
        "input:not([type=hidden]):not([disabled]), textarea:not([disabled]), select:not([disabled])",
      ) ?? [],
    ).filter((el) => el.offsetParent !== null);

    const index = fields.indexOf(target);
    const next = fields[index + 1];
    if (next) {
      next.focus();
      if (next instanceof HTMLInputElement) next.select();
    }
  }

  return (
    <form
      ref={formRef}
      action={guardedAction}
      className="space-y-4 pb-24"
      onKeyDown={handleEnter}
    >
      {hiddenFields?.map((field) => (
        <input key={field.name} type="hidden" name={field.name} value={field.value} />
      ))}

      {photo && (
        <Section title="Nuotrauka" hint="Be nuotraukos kontaktas rodomas su inicialais.">
          <ContactPhotoField
            kind="client"
            contactId={photo.contactId}
            orgId={photo.orgId}
            name={photo.name}
            photoUrl={photo.url}
          />
        </Section>
      )}

      <Section title="Kontakto tipas">
        <div className="flex flex-wrap gap-4">
          {CLIENT_TYPES.map((t) => (
            <label key={t} className="flex items-center gap-2 text-sm text-navy-950/80">
              <input
                type="radio"
                name="client_types"
                value={t}
                checked={clientType === t}
                onChange={() => setClientType(t)}
                className="h-4 w-4 border-navy-900/20 text-navy-900 focus:ring-navy-500/30"
              />
              {t}
            </label>
          ))}
        </div>
      </Section>

      <Section title="Kontaktiniai duomenys">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="field-label">Vardas</label>
            <input
              type="text"
              name="first_name"
              autoFocus
              defaultValue={defaultValues?.first_name ?? ""}
              onInput={() => setNameError(false)}
              aria-invalid={nameError}
              className={`field-input ${nameError ? "border-red-400 ring-2 ring-red-100" : ""}`}
            />
          </div>
          <div>
            <label className="field-label">Pavardė</label>
            <input
              type="text"
              name="last_name"
              defaultValue={defaultValues?.last_name ?? ""}
              onInput={() => setNameError(false)}
              className="field-input"
            />
          </div>
        </div>
        {nameError && (
          <p className="-mt-1 text-xs font-medium text-red-600">
            Įrašyk kontakto vardą{isCompanyOrInstitution ? " arba įmonės pavadinimą" : ""} — be jo kontaktas neišsisaugos.
          </p>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="field-label">Tel. nr.</label>
            <input
              type="tel"
              name="phone"
              defaultValue={defaultValues?.phone ?? ""}
              onBlur={() => void checkDuplicates()}
              className="field-input"
            />
          </div>
          <div>
            <label className="field-label">El. paštas</label>
            <input
              type="email"
              name="email"
              defaultValue={defaultValues?.email ?? ""}
              onBlur={() => void checkDuplicates()}
              className="field-input"
            />
          </div>
        </div>

        {duplicates && duplicates.length > 0 && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-amber-900">
            <p className="text-sm font-semibold">Toks kontaktas agentūroje jau yra</p>
            <ul className="mt-1.5 space-y-1 text-xs">
              {duplicates.map((d, i) => (
                <li key={d.id ?? `hidden-${i}`}>
                  {d.matchedBy === "phone" ? "Tas pats telefonas" : "Tas pats el. paštas"}:{" "}
                  {d.id ? (
                    <a
                      href={`/dashboard/clients/${d.id}`}
                      target="_blank"
                      rel="noreferrer"
                      className="font-semibold underline"
                    >
                      {d.name ?? "kontaktas"}
                    </a>
                  ) : (
                    "kontaktas, kurio tu nematai"
                  )}
                  {d.broker && ` · brokeris ${d.broker}`}
                </li>
              ))}
            </ul>
            <p className="mt-2 text-xs text-amber-800/80">
              Patikrink, ar tai ne tas pats žmogus. Jei kitas — tiesiog tęsk.
            </p>
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="field-label">Gimtadienis (nebūtina)</label>
            <input
              type="date"
              name="birthday"
              defaultValue={defaultValues?.birthday ?? ""}
              className="field-input"
            />
          </div>
          <div>
            <label className="field-label">Rasti adresą</label>
            <AddressAutocomplete onSelect={handleAddressSelect} />
          </div>
        </div>

        <div>
          <label className="field-label">Adresas</label>
          <input
            type="text"
            name="address"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            className="field-input"
          />
        </div>

        {isCompanyOrInstitution && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="field-label">Įmonės pavadinimas</label>
              <input
                type="text"
                name="company_name"
                defaultValue={defaultValues?.company_name ?? ""}
                className="field-input"
              />
            </div>
            <div>
              <label className="field-label">Pareigos</label>
              <input
                type="text"
                name="position"
                defaultValue={defaultValues?.position ?? ""}
                className="field-input"
              />
            </div>
          </div>
        )}
      </Section>

      <Section title="NT objektai" hint="Su kuriais objektais šis kontaktas susijęs.">
        {selectedListings.map((id) => (
          <input key={id} type="hidden" name="listing_ids" value={id} />
        ))}
        <input type="hidden" name="listing_ids__present" value="1" />

        {listings.length === 0 ? (
          <p className="text-sm text-navy-950/40">Objektų dar nėra.</p>
        ) : (
          <>
            <input
              type="text"
              value={listingQuery}
              onChange={(e) => setListingQuery(e.target.value)}
              placeholder="Ieškoti objekto"
              className="field-input"
            />
            <div className="max-h-52 space-y-0.5 overflow-y-auto rounded-xl border border-navy-900/10 bg-white p-1">
              {filteredListings.map((listing) => {
                const checked = selectedListings.includes(listing.id);
                return (
                  <label
                    key={listing.id}
                    className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-navy-50"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setSelectedListings((prev) =>
                          checked ? prev.filter((id) => id !== listing.id) : [...prev, listing.id],
                        )
                      }
                      className="h-4 w-4"
                    />
                    <span className="min-w-0 flex-1 truncate text-navy-950">{listing.label}</span>
                  </label>
                );
              })}
              {filteredListings.length === 0 && (
                <p className="px-2 py-3 text-center text-xs text-navy-950/40">Nieko nerasta.</p>
              )}
            </div>
          </>
        )}
      </Section>

      <Section title="Grupės" hint="Pagal grupę atsiranda tos grupės klasifikacijos laukai.">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 md:grid-cols-3">
          {allGroups.map((g) => (
            <label key={g} className="flex items-center gap-2 text-sm text-navy-950/80">
              <input
                type="checkbox"
                name="groups"
                value={g}
                checked={groups.includes(g)}
                onChange={() => toggleGroup(g)}
                className="h-4 w-4 rounded border-navy-900/20 text-navy-900 focus:ring-navy-500/30"
              />
              {g}
            </label>
          ))}
        </div>
      </Section>

      {groups.includes("Ūkininkai") && (
        <Section title="Klasifikacija: ūkininkai">
          <LocationFields prefix="ukininkai" defaultValue={c.ukininkai} />
          <div>
            <label className="field-label">Žemės tipas</label>
            <SuggestField name="ukininkai_land_type" options={LAND_TYPES} defaultValue={c.ukininkai?.land_type} />
          </div>
          <RangeFields
            prefix="ukininkai_score"
            label="Naudingumo balas"
            defaultMin={c.ukininkai?.score_min}
            defaultMax={c.ukininkai?.score_max}
          />
          <CommonRanges prefix="ukininkai" values={c.ukininkai} withSqm={false} />
        </Section>
      )}

      {groups.includes("Miškininkai") && (
        <Section title="Klasifikacija: miškininkai">
          <div>
            <p className="field-label">Paskirtis</p>
            <SelectAllCheckboxGroup
              name="miskininkai_purpose"
              options={FOREST_PURPOSES}
              allOption="Nesvarbu"
              defaultValues={c.miskininkai?.purpose ?? []}
            />
          </div>
          <LocationFields prefix="miskininkai" defaultValue={c.miskininkai} />
          <CommonRanges prefix="miskininkai" values={c.miskininkai} withSqm={false} />
          <div>
            <p className="field-label">Mediena</p>
            <SelectAllCheckboxGroup
              name="miskininkai_species"
              options={[...TREE_SPECIES, "Visos"]}
              allOption="Visos"
              defaultValues={c.miskininkai?.species ?? []}
            />
          </div>
          <div>
            <label className="field-label">Miško amžius</label>
            <SuggestField
              name="miskininkai_forest_age"
              options={FOREST_AGES}
              defaultValue={c.miskininkai?.forest_age}
            />
          </div>
        </Section>
      )}

      {groups.includes("Gyvenamojo NT supirkėjai") && (
        <Section title="Klasifikacija: gyvenamasis NT">
          <div>
            <p className="field-label">Objekto tipas</p>
            <SelectAllCheckboxGroup
              name="gyvenamasis_property_types"
              options={RESIDENTIAL_PROPERTY_TYPES}
              allOption="Nesvarbu"
              defaultValues={c.gyvenamasis?.property_types ?? []}
            />
          </div>
          <LocationFields prefix="gyvenamasis" defaultValue={c.gyvenamasis} />
          <CommonRanges prefix="gyvenamasis" values={c.gyvenamasis} />
          <div>
            <p className="field-label">Įrengimas</p>
            <SelectAllCheckboxGroup
              name="gyvenamasis_finishing"
              options={RESIDENTIAL_FINISHING}
              allOption="Nesvarbu"
              defaultValues={c.gyvenamasis?.finishing ?? []}
            />
          </div>
        </Section>
      )}

      {groups.includes("NT vystytojai") && (
        <Section title="Klasifikacija: NT vystytojai" hint="Kiekvienas projektas — atskira lentelė.">
          <input type="hidden" name="vystytojai_project_count" value={projects.length} />

          {projects.length === 0 && (
            <p className="text-sm text-navy-950/40">
              Projektų dar nėra. Pridėk bent vieną, kad galėtum nurodyti jo parametrus.
            </p>
          )}

          <div className="space-y-4">
            {projects.map((project, index) => {
              const prefix = `vystytojai_project_${index}`;
              const develops = projectDevelops[project.id] ?? [];

              return (
                <div key={project.id} className="space-y-3 rounded-xl border border-navy-900/10 bg-white p-4">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-semibold text-navy-950">Projektas {index + 1}</p>
                    <button
                      type="button"
                      onClick={() => removeProject(project.id)}
                      className="text-xs font-medium text-red-600 hover:underline"
                    >
                      Pašalinti
                    </button>
                  </div>

                  <LocationFields prefix={prefix} defaultValue={project.defaultValue} />
                  <CommonRanges prefix={prefix} values={project.defaultValue} />
                  <div>
                    <p className="field-label">Ką vysto</p>
                    <SelectAllCheckboxGroup
                      name={`${prefix}_develops`}
                      options={DEVELOPER_DEVELOPS}
                      allOption="Nesvarbu"
                      defaultValues={project.defaultValue.develops ?? []}
                      onChange={(values) =>
                        setProjectDevelops((prev) => ({ ...prev, [project.id]: values }))
                      }
                    />
                  </div>
                  <div>
                    <p className="field-label">Ko ieško</p>
                    <PlainCheckboxGroup
                      name={`${prefix}_looking_for`}
                      options={DEVELOPER_LOOKING_FOR}
                      defaultValues={project.defaultValue.looking_for ?? []}
                    />
                  </div>
                  {develops.includes("Gyvenamąjį NT") && (
                    <div>
                      <p className="field-label">Projekto tipas (jei gyvenamasis)</p>
                      <PlainCheckboxGroup
                        name={`${prefix}_project_residential`}
                        options={DEVELOPER_PROJECT_RESIDENTIAL}
                        defaultValues={project.defaultValue.project_residential ?? []}
                      />
                    </div>
                  )}
                  {develops.includes("Komercinį NT") && (
                    <div>
                      <p className="field-label">Projekto tipas (jei komercinis)</p>
                      <PlainCheckboxGroup
                        name={`${prefix}_project_commercial`}
                        options={DEVELOPER_PROJECT_COMMERCIAL}
                        defaultValues={project.defaultValue.project_commercial ?? []}
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <button type="button" onClick={addProject} className="btn-secondary btn-sm">
            + Pridėti projektą
          </button>
        </Section>
      )}

      {groups.includes("Investuotojai") && (
        <Section
          title="Klasifikacija: investuotojai"
          hint="Kiekvienam pasirinktam objektui atsiranda atskira lentelė su savo rajonu, kaina ir plotu."
        >
          <div>
            <p className="field-label">Į ką investuoja</p>
            <SelectAllCheckboxGroup
              name="investuotojai_invest_in"
              options={INVESTOR_INVEST_IN}
              allOption="Nesvarbu"
              defaultValues={c.investuotojai?.invest_in ?? []}
              onChange={setInvestIn}
            />
          </div>

          <input type="hidden" name="investuotojai_type_count" value={investIn.length} />

          <div className="space-y-4">
            {investIn.map((type, index) => {
              const prefix = `investuotojai_type_${index}`;
              const saved = investorBlocks.find((b) => b.type === type);

              return (
                <div key={type} className="space-y-3 rounded-xl border border-navy-900/10 bg-white p-4">
                  <input type="hidden" name={`${prefix}_name`} value={type} />
                  <p className="text-sm font-semibold text-navy-950">{type}</p>
                  <LocationFields prefix={prefix} defaultValue={saved} />
                  <CommonRanges prefix={prefix} values={saved} />
                  <div>
                    <p className="field-label">Investicijos tikslas</p>
                    <PlainCheckboxGroup
                      name={`${prefix}_purpose`}
                      options={INVESTOR_PURPOSE}
                      defaultValues={saved?.purpose ?? []}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          {investIn.length === 0 && (
            <p className="text-sm text-navy-950/40">
              Pasirink bent vieną objektą viršuje — jam atsiras lentelė.
            </p>
          )}
        </Section>
      )}

      {groups.includes("Verslo / komercinio NT pirkėjai") && (
        <Section title="Klasifikacija: verslo / komercinis NT">
          <div>
            <label className="field-label">Pirkimui ar nuomai</label>
            <SuggestField
              name="verslo_deal_type"
              options={BUSINESS_DEAL_TYPES}
              defaultValue={c.verslo?.deal_type}
            />
          </div>
          <LocationFields prefix="verslo" defaultValue={c.verslo} />
          <CommonRanges prefix="verslo" values={c.verslo} />
          <div>
            <label className="field-label">Objekto tipas</label>
            <SuggestField
              name="verslo_object_type"
              options={BUSINESS_OBJECT_TYPES}
              defaultValue={c.verslo?.object_type}
              placeholder="Pasirink arba parašyk savo variantą"
            />
          </div>
          <div>
            <label className="field-label">Kam reikalingas objektas</label>
            <SuggestField
              name="verslo_needed_for"
              options={BUSINESS_NEEDED_FOR}
              defaultValue={c.verslo?.needed_for}
              placeholder="Pasirink arba parašyk savo variantą"
            />
          </div>
        </Section>
      )}

      <Section title="Dalintis kontaktu" hint="Pagal nutylėjimą kontaktą matai tik tu.">
        <input type="hidden" name="shared_with__present" value="1" />
        <OrgMembersPicker
          name="shared_with"
          members={orgMembers}
          defaultSelected={defaultValues?.shared_with ?? []}
        />
      </Section>

      <Section title="Komentaras">
        <textarea name="comment" rows={4} defaultValue={defaultValues?.comment ?? ""} className="field-input" />
      </Section>

      {/* Always reachable, however long the form gets. */}
      <div className="sticky bottom-0 -mx-1 flex items-center justify-end gap-3 border-t border-navy-900/10 bg-white/95 px-1 py-3 backdrop-blur">
        <button
          type="submit"
          disabled={isSubmitting}
          className="btn-primary disabled:cursor-not-allowed disabled:opacity-40"
        >
          {isSubmitting ? "Saugoma..." : submitLabel}
        </button>
      </div>
    </form>
  );
}
