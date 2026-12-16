"use client";

import { Select } from "@/app/dashboard/select";
import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import {
  LISTING_PROPERTY_TYPES as PROPERTY_TYPES,
  LISTING_STATUSES as STATUSES,
  DEAL_TYPES,
  APARTMENT_SUBTYPES,
  HOUSE_SUBTYPES,
  BUILDING_TYPES,
  HEATING_TYPES,
  FINISHING_STATUSES,
  WINDOW_ORIENTATIONS,
  APARTMENT_FEATURES,
  APARTMENT_EXTRA_ROOMS,
  APARTMENT_AMENITIES,
  APARTMENT_SECURITY,
  HOUSE_FEATURES,
  HOUSE_EXTRA_ROOMS,
  HOUSE_AMENITIES,
  HOUSE_SECURITY,
  WATER_BODIES,
  WATER_SOURCES,
  ROOM_COUNT_SUGGESTIONS,
  ENERGY_CLASSES,
} from "./listing-constants";
import { CheckboxGroup } from "./checkbox-group";
import { PhotoDropzone } from "./photo-dropzone";
import { SuggestField } from "./suggest-field";
import { AiFillPanel } from "./ai-fill-panel";
import { COUNTRIES, MUNICIPALITIES, matchMunicipality } from "./location-constants";
import { AddressAutocomplete, type GeocodeResult } from "../address-autocomplete";
import { unstable_rethrow } from "next/navigation";
import type { ActionResult } from "@/lib/action-result";
import { showToast } from "../toast";

// Leaflet touches `window` at module load time, so it can only ever run in
// the browser — ssr: false keeps it out of the server render entirely.
const LocationPinPicker = dynamic(
  () => import("./location-pin-picker").then((m) => m.LocationPinPicker),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-64 w-full items-center justify-center rounded-xl border border-navy-900/10 text-sm text-navy-950/40">
        Kraunamas žemėlapis...
      </div>
    ),
  },
);

type ListingFormValues = {
  title?: string;
  description?: string | null;
  address?: string | null;
  property_type?: string;
  status?: string;
  price?: number | null;
  area_sqm?: number | null;
  rooms?: number | null;
  floor?: number | null;
  floors_total?: number | null;
  year_built?: number | null;
  house_number?: string | null;
  apartment_number?: string | null;
  house_number_visible?: boolean;
  apartment_number_visible?: boolean;
  building_type?: string | null;
  finishing_status?: string | null;
  window_orientation?: string | null;
  deal_type?: string | null;
  subtype?: string | null;
  energy_class?: string | null;
  country?: string | null;
  municipality?: string | null;
  settlement?: string | null;
  microdistrict?: string | null;
  street?: string | null;
  lat?: number | null;
  lon?: number | null;
  has_elevator?: boolean | null;
  is_renovated?: boolean | null;
  heating_types?: string[] | null;
  features?: string[] | null;
  extra_rooms?: string[] | null;
  amenities?: string[] | null;
  security_features?: string[] | null;
  land_area_ares?: number | null;
  sold_without_land?: boolean | null;
  nearest_water_body?: string | null;
  water_distance_m?: number | null;
  water_source?: string[] | null;
  has_solar_panels?: boolean | null;
};

type LocationSuggestions = {
  municipalities: string[];
  settlements: string[];
  microdistricts: string[];
  streets: string[];
};

export function ListingForm({
  action,
  defaultValues,
  submitLabel,
  hiddenFields,
  showPhotoUpload,
  locationSuggestions,
}: {
  // An action may return { error } (or throw); either way the form stays
  // filled in and the reason is shown, instead of the page being replaced
  // by an error screen with everything typed lost.
  action: (formData: FormData) => ActionResult | void | Promise<ActionResult | void>;
  defaultValues?: ListingFormValues;
  submitLabel: string;
  hiddenFields?: { name: string; value: string }[];
  showPhotoUpload?: boolean;
  locationSuggestions?: LocationSuggestions;
}) {
  const formRef = useRef<HTMLFormElement>(null);

  // Most fields are uncontrolled (defaultValue), so AI-filled values are
  // applied by remounting them with new defaults. The photo picker sits
  // outside the remounted parts, so already-chosen photos survive a fill.
  const [values, setValues] = useState<ListingFormValues | undefined>(defaultValues);
  const [fillVersion, setFillVersion] = useState(0);

  function applyAiValues(next: ListingFormValues) {
    setValues(next);
    setFillVersion((v) => v + 1);
    setHighlightEmpty(true);
  }

  // After an AI fill, whatever it couldn't fill is marked so the broker can
  // spot what's left at a glance. Fields are uncontrolled, so emptiness is
  // read from the DOM and re-checked as they're typed into.
  const [highlightEmpty, setHighlightEmpty] = useState(false);
  const [emptyCount, setEmptyCount] = useState(0);

  useEffect(() => {
    const form = formRef.current;
    if (!form) return;

    function markEmpty() {
      let count = 0;
      form!
        .querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(".field-input[name]")
        .forEach((el) => {
          const empty = highlightEmpty && el.type !== "hidden" && !el.value.trim();
          el.toggleAttribute("data-ai-empty", empty);
          if (empty) count++;
        });
      form!.querySelectorAll<HTMLElement>("[data-checkbox-group]").forEach((group) => {
        const empty =
          highlightEmpty && !group.querySelector('input[type="checkbox"]:checked, input[type="hidden"][name]');
        group.toggleAttribute("data-ai-empty", empty);
        if (empty) count++;
      });
      setEmptyCount(count);
    }

    // Deferred a frame so remounted fields (and their controlled values)
    // are in the DOM before they're checked.
    const frame = requestAnimationFrame(markEmpty);
    if (!highlightEmpty) return () => cancelAnimationFrame(frame);

    form.addEventListener("input", markEmpty);
    form.addEventListener("change", markEmpty);
    // Sections come and go when the property type changes.
    const observer = new MutationObserver(markEmpty);
    observer.observe(form, { childList: true, subtree: true });

    return () => {
      cancelAnimationFrame(frame);
      form.removeEventListener("input", markEmpty);
      form.removeEventListener("change", markEmpty);
      observer.disconnect();
    };
  }, [highlightEmpty, fillVersion]);

  // Guards against double-submit: a ref because it must block a second
  // click synchronously, before React has re-rendered with the button
  // disabled — state alone is too slow to catch two clicks in quick
  // succession.
  const submittingRef = useRef(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function guardedAction(formData: FormData) {
    if (submittingRef.current) return;
    submittingRef.current = true;
    setIsSubmitting(true);
    try {
      const result = await action(formData);
      if (result?.error) showToast(result.error, "error");
    } catch (err) {
      unstable_rethrow(err);
      console.error(err);
      showToast("Nepavyko išsaugoti. Patikrink ryšį ir bandyk dar kartą.", "error");
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  }

  return (
    <form ref={formRef} action={guardedAction} className="card space-y-4 p-6">
      {hiddenFields?.map((field) => (
        <input
          key={field.name}
          type="hidden"
          name={field.name}
          value={field.value}
        />
      ))}

      <AiFillPanel formRef={formRef} onFilled={applyAiValues} />

      {highlightEmpty && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
          <span>
            {emptyCount > 0
              ? `Neužpildytų laukų: ${emptyCount} — jie pažymėti geltonai.`
              : "Visi laukai užpildyti."}
          </span>
          <button
            type="button"
            onClick={() => setHighlightEmpty(false)}
            className="font-medium hover:underline"
          >
            Slėpti žymėjimą
          </button>
        </div>
      )}

      <div>
        <label className="field-label">Pavadinimas</label>
        <input
          key={fillVersion}
          type="text"
          name="title"
          required
          defaultValue={values?.title}
          className="field-input"
        />
      </div>

      {showPhotoUpload && (
        <div>
          <p className="field-label">Nuotraukos</p>
          <PhotoDropzone />
        </div>
      )}

      <ListingFields
        key={fillVersion}
        defaultValues={values}
        locationSuggestions={locationSuggestions}
      />

      <button
        type="submit"
        disabled={isSubmitting}
        className="btn-primary disabled:cursor-not-allowed disabled:opacity-60"
      >
        {isSubmitting ? "Saugoma..." : submitLabel}
      </button>
    </form>
  );
}

function ListingFields({
  defaultValues,
  locationSuggestions,
}: {
  defaultValues?: ListingFormValues;
  locationSuggestions?: LocationSuggestions;
}) {
  const [propertyType, setPropertyType] = useState(
    defaultValues?.property_type ?? "apartment",
  );
  const knownCountries = COUNTRIES.map((c) => c.value);
  const initialCountry = defaultValues?.country ?? "Lietuva";
  const [country, setCountry] = useState(
    knownCountries.includes(initialCountry) ? initialCountry : "Kita",
  );
  const [customCountry, setCustomCountry] = useState(
    knownCountries.includes(initialCountry) ? "" : initialCountry,
  );
  const isApartment = propertyType === "apartment";
  const isHouse = propertyType === "house";
  const isResidential = isApartment || isHouse;
  const isLithuania = country === "Lietuva";

  // Filled in by AddressAutocomplete, but otherwise just the normal
  // controlled values for these fields — the fields themselves, their
  // names, and how they're submitted are unchanged.
  const [municipality, setMunicipality] = useState(defaultValues?.municipality ?? "");
  const [settlement, setSettlement] = useState(defaultValues?.settlement ?? "");
  const [microdistrict, setMicrodistrict] = useState(defaultValues?.microdistrict ?? "");
  const [street, setStreet] = useState(defaultValues?.street ?? "");
  const [houseNumber, setHouseNumber] = useState(defaultValues?.house_number ?? "");
  const [apartmentNumber, setApartmentNumber] = useState(defaultValues?.apartment_number ?? "");
  const [coords, setCoords] = useState<{ lat: number; lon: number } | null>(
    defaultValues?.lat != null && defaultValues?.lon != null
      ? { lat: defaultValues.lat, lon: defaultValues.lon }
      : null,
  );

  function handleAddressSelect(result: GeocodeResult, parsedApartmentNumber: string | null) {
    if (result.country) {
      const match = COUNTRIES.find((c) => c.label === result.country);
      if (match) {
        setCountry(match.value);
        setCustomCountry("");
      } else {
        setCountry("Kita");
        setCustomCountry(result.country);
      }
    }

    const resolvedIsLithuania = result.country
      ? result.country === "Lietuva"
      : isLithuania;
    setMunicipality(
      resolvedIsLithuania
        ? matchMunicipality(result.municipality)
        : (result.municipality ?? ""),
    );
    setSettlement(result.settlement ?? "");
    setMicrodistrict(result.microdistrict ?? "");
    setStreet(result.street ?? "");
    setHouseNumber(result.houseNumber ?? "");
    if (parsedApartmentNumber) setApartmentNumber(parsedApartmentNumber);
    setCoords(result.lat != null && result.lon != null ? { lat: result.lat, lon: result.lon } : null);
  }

  return (
    <>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="field-label">Tipas</label>
          <Select
            name="property_type"
            value={propertyType}
            onChange={(e) => setPropertyType(e.target.value)}
            className="field-input"
          >
            {PROPERTY_TYPES.map((type) => (
              <option key={type.value} value={type.value}>
                {type.label}
              </option>
            ))}
          </Select>
        </div>

        <div>
          <label className="field-label">Būsena</label>
          <Select
            name="status"
            defaultValue={defaultValues?.status ?? "active"}
            className="field-input"
          >
            {STATUSES.map((status) => (
              <option key={status.value} value={status.value}>
                {status.label}
              </option>
            ))}
          </Select>
        </div>
      </div>

      {isResidential && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="field-label">Sandoris</label>
            <SuggestField
              name="deal_type"
              options={DEAL_TYPES}
              defaultValue={defaultValues?.deal_type ?? "Pardavimas"}
            />
          </div>

          <div>
            <label className="field-label">Objekto tipas</label>
            <SuggestField
              name="subtype"
              options={isApartment ? APARTMENT_SUBTYPES : HOUSE_SUBTYPES}
              defaultValue={defaultValues?.subtype}
            />
          </div>
        </div>
      )}

      {isResidential ? (
        <div id="vieta" className="scroll-mt-24 space-y-4 rounded-2xl border border-navy-900/10 bg-navy-50/60 p-4">
          <p className="text-sm font-semibold text-navy-950">Vieta</p>

          <div>
            <label className="field-label">Rasti adresą</label>
            <AddressAutocomplete onSelect={handleAddressSelect} />
            <p className="mt-1 text-xs text-navy-950/40">
              Suraskite adresą — laukai žemiau užsipildys automatiškai, o
              tada juos galėsite pakoreguoti.
            </p>
            <input type="hidden" name="lat" value={coords?.lat ?? ""} />
            <input type="hidden" name="lon" value={coords?.lon ?? ""} />
          </div>

          <div>
            <label className="field-label">Tikslus taškas žemėlapyje</label>
            <LocationPinPicker
              lat={coords?.lat ?? null}
              lon={coords?.lon ?? null}
              onChange={(lat, lon) => setCoords({ lat, lon })}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="field-label">Šalis</label>
              <Select
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                className="field-input"
              >
                {COUNTRIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </Select>

              {country === "Kita" ? (
                <input
                  type="text"
                  name="country"
                  placeholder="Įrašykite šalies pavadinimą"
                  value={customCountry}
                  onChange={(e) => setCustomCountry(e.target.value)}
                  className="field-input mt-2"
                />
              ) : (
                <input type="hidden" name="country" value={country} />
              )}
            </div>

            <div>
              <label className="field-label">Savivaldybė</label>
              {isLithuania ? (
                <Select
                  name="municipality"
                  value={municipality}
                  onChange={(e) => setMunicipality(e.target.value)}
                  className="field-input"
                >
                  <option value="">—</option>
                  {MUNICIPALITIES.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </Select>
              ) : (
                <SuggestField
                  name="municipality"
                  options={locationSuggestions?.municipalities ?? []}
                  value={municipality}
                  onChange={setMunicipality}
                />
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="field-label">Gyvenvietė</label>
              <SuggestField
                name="settlement"
                options={locationSuggestions?.settlements ?? []}
                value={settlement}
                onChange={setSettlement}
              />
            </div>

            <div>
              <label className="field-label">Mikrorajonas</label>
              <SuggestField
                name="microdistrict"
                options={locationSuggestions?.microdistricts ?? []}
                value={microdistrict}
                onChange={setMicrodistrict}
              />
            </div>
          </div>

          <div>
            <label className="field-label">Gatvė</label>
            <SuggestField
              name="street"
              options={locationSuggestions?.streets ?? []}
              value={street}
              onChange={setStreet}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="field-label">Namo numeris</label>
              <input
                type="text"
                name="house_number"
                value={houseNumber}
                onChange={(e) => setHouseNumber(e.target.value)}
                className="field-input"
              />
              <label className="mt-1.5 flex items-center gap-2 text-xs text-navy-950/50">
                <input
                  type="checkbox"
                  name="house_number_visible"
                  defaultChecked={defaultValues?.house_number_visible ?? true}
                />
                Rodyti viešame skelbime
              </label>
            </div>

            {isApartment && (
              <div>
                <label className="field-label">Buto numeris</label>
                <input
                  type="text"
                  name="apartment_number"
                  value={apartmentNumber}
                  onChange={(e) => setApartmentNumber(e.target.value)}
                  className="field-input"
                />
                <label className="mt-1.5 flex items-center gap-2 text-xs text-navy-950/50">
                  <input
                    type="checkbox"
                    name="apartment_number_visible"
                    defaultChecked={
                      defaultValues?.apartment_number_visible ?? true
                    }
                  />
                  Rodyti viešame skelbime
                </label>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div>
          <label className="field-label">Adresas</label>
          <input
            type="text"
            name="address"
            defaultValue={defaultValues?.address ?? ""}
            className="field-input"
          />
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div>
          <label className="field-label">Kaina (€)</label>
          <input
            type="number"
            name="price"
            min="0"
            step="any"
            defaultValue={defaultValues?.price ?? undefined}
            className="field-input"
          />
        </div>

        <div>
          <label className="field-label">Plotas (m²)</label>
          <input
            type="number"
            name="area_sqm"
            min="0"
            step="any"
            defaultValue={defaultValues?.area_sqm ?? undefined}
            className="field-input"
          />
        </div>

        <div>
          <label className="field-label">Kambarių sk.</label>
          <input
            type="number"
            name="rooms"
            min="0"
            step="any"
            list="room-count-suggestions"
            defaultValue={defaultValues?.rooms ?? undefined}
            className="field-input"
          />
          <datalist id="room-count-suggestions">
            {ROOM_COUNT_SUGGESTIONS.map((r) => (
              <option key={r} value={r} />
            ))}
          </datalist>
        </div>
      </div>

      {isHouse && (
        <div id="sklypas" className="scroll-mt-24 space-y-4 rounded-2xl border border-navy-900/10 bg-navy-50/60 p-4">
          <p className="text-sm font-semibold text-navy-950">Sklypas</p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="field-label">Sklypo plotas (arais)</label>
              <input
                type="number"
                name="land_area_ares"
                min="0"
                step="any"
                defaultValue={defaultValues?.land_area_ares ?? undefined}
                className="field-input"
              />
            </div>

            <div className="flex items-end pb-2.5">
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  name="sold_without_land"
                  defaultChecked={defaultValues?.sold_without_land ?? false}
                />
                Parduodama be sklypo
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="field-label">Artimiausias vandens telkinys</label>
              <SuggestField
                name="nearest_water_body"
                options={WATER_BODIES}
                defaultValue={defaultValues?.nearest_water_body}
              />
            </div>

            <div>
              <label className="field-label">Iki vandens telkinio (m)</label>
              <input
                type="number"
                name="water_distance_m"
                min="0"
                step="any"
                defaultValue={defaultValues?.water_distance_m ?? undefined}
                className="field-input"
              />
            </div>

            <div className="flex items-end pb-2.5">
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  name="has_solar_panels"
                  defaultChecked={defaultValues?.has_solar_panels ?? false}
                />
                Yra saulės elektrinė
              </label>
            </div>
          </div>

          <div>
            <p className="field-label">Vanduo</p>
            <CheckboxGroup
              name="water_source"
              options={WATER_SOURCES}
              defaultValues={defaultValues?.water_source ?? []}
            />
          </div>
        </div>
      )}

      {isResidential && (
        <>
          <div id="pastatas" className="scroll-mt-24 space-y-4 rounded-2xl border border-navy-900/10 bg-navy-50/60 p-4">
            <p className="text-sm font-semibold text-navy-950">
              Pastato duomenys
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {isApartment && (
                <div>
                  <label className="field-label">Aukštas</label>
                  <input
                    type="number"
                    name="floor"
                    step="any"
                    defaultValue={defaultValues?.floor ?? undefined}
                    className="field-input"
                  />
                </div>
              )}

              <div>
                <label className="field-label">Aukštų sk.</label>
                <input
                  type="number"
                  name="floors_total"
                  min="0"
                  step="any"
                  defaultValue={defaultValues?.floors_total ?? undefined}
                  className="field-input"
                />
              </div>

              <div>
                <label className="field-label">Metai</label>
                <input
                  type="number"
                  name="year_built"
                  min="1800"
                  step="any"
                  defaultValue={defaultValues?.year_built ?? undefined}
                  className="field-input"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-6">
              {isApartment && (
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    name="has_elevator"
                    defaultChecked={defaultValues?.has_elevator ?? false}
                  />
                  Yra liftas
                </label>
              )}

              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  name="is_renovated"
                  defaultChecked={defaultValues?.is_renovated ?? false}
                />
                Namas renovuotas
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="field-label">Pastato tipas</label>
                <SuggestField
                  name="building_type"
                  options={BUILDING_TYPES}
                  defaultValue={defaultValues?.building_type}
                />
              </div>

              <div>
                <label className="field-label">Įrengimas</label>
                <SuggestField
                  name="finishing_status"
                  options={FINISHING_STATUSES}
                  defaultValue={defaultValues?.finishing_status}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {isApartment && (
                <div>
                  <label className="field-label">Langų orientacija</label>
                  <SuggestField
                    name="window_orientation"
                    options={WINDOW_ORIENTATIONS}
                    defaultValue={defaultValues?.window_orientation}
                  />
                </div>
              )}

              <div>
                <label className="field-label">
                  Energinio naudingumo klasė
                </label>
                <SuggestField
                  name="energy_class"
                  options={ENERGY_CLASSES}
                  defaultValue={defaultValues?.energy_class}
                />
              </div>
            </div>
          </div>

          <div id="sildymas" className="scroll-mt-24 space-y-2 rounded-2xl border border-navy-900/10 bg-navy-50/60 p-4">
            <p className="text-sm font-semibold text-navy-950">Šildymas</p>
            <CheckboxGroup
              name="heating_types"
              options={HEATING_TYPES}
              defaultValues={defaultValues?.heating_types ?? []}
            />
          </div>

          <div id="ypatybes" className="scroll-mt-24 space-y-2 rounded-2xl border border-navy-900/10 bg-navy-50/60 p-4">
            <p className="text-sm font-semibold text-navy-950">Ypatybės</p>
            <CheckboxGroup
              name="features"
              options={isApartment ? APARTMENT_FEATURES : HOUSE_FEATURES}
              defaultValues={defaultValues?.features ?? []}
            />
          </div>

          <div className="space-y-2 rounded-2xl border border-navy-900/10 bg-navy-50/60 p-4">
            <p className="text-sm font-semibold text-navy-950">
              Papildomos patalpos
            </p>
            <CheckboxGroup
              name="extra_rooms"
              options={
                isApartment ? APARTMENT_EXTRA_ROOMS : HOUSE_EXTRA_ROOMS
              }
              defaultValues={defaultValues?.extra_rooms ?? []}
            />
          </div>

          <div className="space-y-2 rounded-2xl border border-navy-900/10 bg-navy-50/60 p-4">
            <p className="text-sm font-semibold text-navy-950">
              Papildoma įranga
            </p>
            <CheckboxGroup
              name="amenities"
              options={isApartment ? APARTMENT_AMENITIES : HOUSE_AMENITIES}
              defaultValues={defaultValues?.amenities ?? []}
            />
          </div>

          <div className="space-y-2 rounded-2xl border border-navy-900/10 bg-navy-50/60 p-4">
            <p className="text-sm font-semibold text-navy-950">Apsauga</p>
            <CheckboxGroup
              name="security_features"
              options={isApartment ? APARTMENT_SECURITY : HOUSE_SECURITY}
              defaultValues={defaultValues?.security_features ?? []}
            />
          </div>
        </>
      )}

      <div>
        <label className="field-label">Aprašymas</label>
        <textarea
          name="description"
          rows={4}
          defaultValue={defaultValues?.description ?? ""}
          className="field-input"
        />
      </div>
    </>
  );
}
