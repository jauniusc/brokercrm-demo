function textField(formData: FormData, name: string) {
  return String(formData.get(name) ?? "").trim() || null;
}

function numberField(formData: FormData, name: string) {
  const raw = String(formData.get(name) ?? "").trim();
  return raw ? Number(raw) : null;
}

function finiteField(formData: FormData, name: string) {
  const value = numberField(formData, name);
  return value != null && Number.isFinite(value) ? value : null;
}

// Sizes, prices and counts are never negative. The form already refuses a
// minus sign, but nothing stops a hand-made request, so a negative value is
// dropped here rather than stored. Only lat/lon and a basement floor may be
// signed, and those keep using numberField.
function nonNegativeField(formData: FormData, name: string) {
  const value = numberField(formData, name);
  if (value == null || !Number.isFinite(value) || value < 0) return null;
  return value;
}

// A map coordinate outside the globe (a typo, a swapped field) would put
// the pin nowhere — it's dropped instead.
function coordinateField(formData: FormData, name: string, limit: number) {
  const value = numberField(formData, name);
  if (value == null || !Number.isFinite(value) || Math.abs(value) > limit) return null;
  return value;
}

function checkboxField(formData: FormData, name: string) {
  return formData.get(name) != null;
}

function multiSelectField(formData: FormData, name: string): string[] | null {
  const values = formData.getAll(name).map(String).filter(Boolean);
  return values.length > 0 ? values : null;
}

// Reads the listing form into database columns. Shared by the save actions
// and the AI fill action (which needs the form's current state as context),
// so it doesn't enforce the required title itself.
export function parseListingFields(formData: FormData) {
  const propertyType = String(formData.get("property_type") ?? "apartment");
  const isApartment = propertyType === "apartment";
  const isHouse = propertyType === "house";
  const isResidential = isApartment || isHouse;

  return {
    title: String(formData.get("title") ?? "").trim(),
    description: textField(formData, "description"),
    property_type: propertyType,
    status: String(formData.get("status") ?? "active"),
    price: nonNegativeField(formData, "price"),
    area_sqm: nonNegativeField(formData, "area_sqm"),
    rooms: nonNegativeField(formData, "rooms"),

    // Generic address, used only for land/commercial listings.
    address: isResidential ? null : textField(formData, "address"),

    // Everything below applies to apartments and houses — cleared for any
    // other type. A few fields are further apartment- or house-only.
    deal_type: isResidential ? textField(formData, "deal_type") : null,
    subtype: isResidential ? textField(formData, "subtype") : null,
    country: isResidential ? textField(formData, "country") : null,
    municipality: isResidential ? textField(formData, "municipality") : null,
    settlement: isResidential ? textField(formData, "settlement") : null,
    microdistrict: isResidential ? textField(formData, "microdistrict") : null,
    street: isResidential ? textField(formData, "street") : null,
    lat: isResidential ? coordinateField(formData, "lat", 90) : null,
    lon: isResidential ? coordinateField(formData, "lon", 180) : null,
    house_number: isResidential ? textField(formData, "house_number") : null,
    house_number_visible: isResidential ? checkboxField(formData, "house_number_visible") : true,
    apartment_number: isApartment ? textField(formData, "apartment_number") : null,
    apartment_number_visible: isApartment
      ? checkboxField(formData, "apartment_number_visible")
      : true,
    floor: isApartment ? finiteField(formData, "floor") : null,
    floors_total: isResidential ? nonNegativeField(formData, "floors_total") : null,
    year_built: isResidential ? nonNegativeField(formData, "year_built") : null,
    has_elevator: isApartment ? checkboxField(formData, "has_elevator") : null,
    is_renovated: isResidential ? checkboxField(formData, "is_renovated") : null,
    building_type: isResidential ? textField(formData, "building_type") : null,
    finishing_status: isResidential ? textField(formData, "finishing_status") : null,
    window_orientation: isApartment ? textField(formData, "window_orientation") : null,
    energy_class: isResidential ? textField(formData, "energy_class") : null,
    heating_types: isResidential ? multiSelectField(formData, "heating_types") : null,
    features: isResidential ? multiSelectField(formData, "features") : null,
    extra_rooms: isResidential ? multiSelectField(formData, "extra_rooms") : null,
    amenities: isResidential ? multiSelectField(formData, "amenities") : null,
    security_features: isResidential ? multiSelectField(formData, "security_features") : null,

    // House-only.
    land_area_ares: isHouse ? nonNegativeField(formData, "land_area_ares") : null,
    sold_without_land: isHouse ? checkboxField(formData, "sold_without_land") : null,
    nearest_water_body: isHouse ? textField(formData, "nearest_water_body") : null,
    water_distance_m: isHouse ? nonNegativeField(formData, "water_distance_m") : null,
    water_source: isHouse ? multiSelectField(formData, "water_source") : null,
    has_solar_panels: isHouse ? checkboxField(formData, "has_solar_panels") : null,
  };
}

export type ListingFields = ReturnType<typeof parseListingFields>;
