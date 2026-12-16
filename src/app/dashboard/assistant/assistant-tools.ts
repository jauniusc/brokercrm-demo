import type Anthropic from "@anthropic-ai/sdk";
import { revalidatePath } from "next/cache";
import { getAuthUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { dbError } from "@/lib/db-error";
import { normalizePhone } from "@/lib/phone";
import { createTask, deleteTask, updateTask, updateTaskStatus } from "../tasks/actions";
import { updateListingStatus } from "../listings/actions";
import { createDeal, deleteDeal } from "../deals/actions";
import { createComment } from "../comments/actions";
import {
  TASK_STATUSES,
  TASK_TYPES,
  PRIORITY_LABELS,
  STATUS_LABELS,
  TASK_TYPE_LABELS,
} from "../tasks/task-constants";
import { LISTING_STATUSES } from "../listings/listing-constants";
import { formatZonedDateTime, parseZonedDateTime, zonedDateTimeLocalValue } from "@/lib/time-zone";

// The assistant talks to the system through this fixed set of tools. Reads
// run the moment the model asks for them; writes are never executed here —
// they come back to the broker as proposals to confirm (see actions.ts).
// Everything goes through the signed-in user's own Supabase client, so the
// database's row-level security is what ultimately decides what the
// assistant can see or change: it can never exceed the broker's own rights.

type Args = Record<string, unknown>;

type ParamSchema = {
  type: "string" | "number" | "integer" | "boolean";
  description: string;
  enum?: string[];
};

function tool(
  name: string,
  description: string,
  properties: Record<string, ParamSchema>,
  required: string[] = [],
): Anthropic.Tool {
  return { name, description, input_schema: { type: "object", properties, required } };
}

const str = (args: Args, key: string) => {
  const value = args[key];
  return typeof value === "string" && value.trim() ? value.trim() : null;
};

const numberOf = (args: Args, key: string) => {
  const value = args[key];
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() && Number.isFinite(Number(value))) return Number(value);
  return null;
};

// A key the model sent at all — even as "" — means "change this field";
// a missing key means "leave it alone". An empty string clears the field.
const has = (args: Args, key: string) => Object.prototype.hasOwnProperty.call(args, key);

const LISTING_STATUS_VALUES: string[] = LISTING_STATUSES.map((s) => s.value);
const LISTING_STATUS_LABELS: Record<string, string> = Object.fromEntries(
  LISTING_STATUSES.map((s) => [s.value, s.label]),
);
const TASK_STATUS_VALUES: string[] = TASK_STATUSES.map((s) => s.value);
const TASK_TYPE_VALUES: string[] = TASK_TYPES.map((t) => t.value);
const PRIORITY_VALUES = ["low", "medium", "high"];
const COMMENT_ENTITIES = ["task", "listing", "client"];

const limitOf = (args: Args, fallback = 10) => {
  const n = numberOf(args, "limit");
  return Math.min(50, Math.max(1, n ?? fallback));
};

function clientName(c: { first_name: string | null; last_name: string | null; company_name: string | null }) {
  return [c.first_name, c.last_name].filter(Boolean).join(" ") || c.company_name || "Be pavadinimo";
}

const shortDateTime = (value: string) => formatZonedDateTime(value, { dateStyle: "short", timeStyle: "short" });

// ---------------------------------------------------------------------------
// Read tools — executed immediately.
// ---------------------------------------------------------------------------

export const READ_TOOLS: Anthropic.Tool[] = [
  tool(
    "search_tasks",
    "Randa užduotis. Naudok, kai reikia užduoties ID arba kai brokeris klausia apie savo darbus, terminus, vėlavimus.",
    {
      query: { type: "string", description: "Teksto fragmentas užduoties pavadinime." },
      status: { type: "string", description: "Būsena.", enum: TASK_STATUS_VALUES },
      due_from: { type: "string", description: "Nuo kurios datos (YYYY-MM-DD)." },
      due_to: { type: "string", description: "Iki kurios datos imtinai (YYYY-MM-DD)." },
      client_id: { type: "string", description: "Tik šio kliento užduotys." },
      listing_id: { type: "string", description: "Tik šio objekto užduotys." },
      limit: { type: "integer", description: "Kiek daugiausia grąžinti (1-50)." },
    },
  ),
  tool(
    "search_clients",
    "Randa klientus pagal vardą, įmonę, telefoną ar el. paštą. Grąžina jų ID ir kontaktus.",
    {
      query: { type: "string", description: "Vardas, pavardė, įmonė, telefonas ar el. paštas." },
      limit: { type: "integer", description: "Kiek daugiausia grąžinti (1-50)." },
    },
  ),
  tool(
    "search_listings",
    "Randa NT objektus (skelbimus) pagal kriterijus. Naudok objekto ID gavimui ir pirkėjo paieškai.",
    {
      query: { type: "string", description: "Fragmentas pavadinime, gatvėje ar mieste." },
      status: { type: "string", description: "Būsena.", enum: LISTING_STATUS_VALUES },
      settlement: { type: "string", description: "Miestas ar gyvenvietė." },
      min_price: { type: "number", description: "Minimali kaina eurais." },
      max_price: { type: "number", description: "Maksimali kaina eurais." },
      min_rooms: { type: "integer", description: "Mažiausiai kambarių." },
      max_rooms: { type: "integer", description: "Daugiausiai kambarių." },
      limit: { type: "integer", description: "Kiek daugiausia grąžinti (1-50)." },
    },
  ),
  tool(
    "search_deals",
    "Grąžina sandorius pasirinktu laikotarpiu ir jų sumas (kaina, komisas). Naudok ataskaitoms, uždarbio klausimams ir sandorio ID gavimui.",
    {
      date_from: { type: "string", description: "Nuo kurios datos (YYYY-MM-DD)." },
      date_to: { type: "string", description: "Iki kurios datos imtinai (YYYY-MM-DD)." },
      limit: { type: "integer", description: "Kiek daugiausia grąžinti (1-50)." },
    },
  ),
];

export async function runReadTool(name: string, args: Args): Promise<unknown> {
  const supabase = await createClient();

  if (name === "search_tasks") {
    let query = supabase
      .from("tasks")
      .select("id, title, description, location, start_time, end_time, status, priority, task_type, client_id, listing_id")
      .order("start_time", { ascending: true })
      .limit(limitOf(args));

    const text = str(args, "query");
    const status = str(args, "status");
    const from = str(args, "due_from");
    const to = str(args, "due_to");
    const clientId = str(args, "client_id");
    const listingId = str(args, "listing_id");

    if (text) query = query.ilike("title", `%${text}%`);
    if (status && TASK_STATUS_VALUES.includes(status)) query = query.eq("status", status);
    if (from) query = query.gte("start_time", `${from}T00:00:00Z`);
    if (to) query = query.lte("start_time", `${to}T23:59:59Z`);
    if (clientId) query = query.eq("client_id", clientId);
    if (listingId) query = query.eq("listing_id", listingId);

    const { data, error } = await query;
    if (error) {
      console.error("Assistant read tool failed:", error);
      return { error: "Nepavyko gauti duomenų." };
    }
    return {
      tasks: (data ?? []).map((t) => ({
        id: t.id,
        title: t.title,
        pradžia: shortDateTime(t.start_time as string),
        pabaiga: t.end_time ? shortDateTime(t.end_time as string) : null,
        būsena: STATUS_LABELS[t.status as string] ?? t.status,
        prioritetas: PRIORITY_LABELS[t.priority as string] ?? t.priority,
        tipas: TASK_TYPE_LABELS[t.task_type as string] ?? t.task_type,
        vieta: t.location,
        aprašymas: t.description,
        client_id: t.client_id,
        listing_id: t.listing_id,
      })),
    };
  }

  if (name === "search_clients") {
    let query = supabase
      .from("clients")
      .select("id, first_name, last_name, company_name, phone, email, address, comment, created_at")
      .order("created_at", { ascending: false })
      .limit(limitOf(args));

    const text = str(args, "query");
    if (text) {
      const like = `%${text}%`;
      query = query.or(
        `first_name.ilike.${like},last_name.ilike.${like},company_name.ilike.${like},phone.ilike.${like},email.ilike.${like}`,
      );
    }

    const { data, error } = await query;
    if (error) {
      console.error("Assistant read tool failed:", error);
      return { error: "Nepavyko gauti duomenų." };
    }
    return {
      clients: (data ?? []).map((c) => ({
        id: c.id,
        vardas: clientName(c),
        telefonas: c.phone,
        el_paštas: c.email,
        adresas: c.address,
        pastaba: c.comment,
      })),
    };
  }

  if (name === "search_listings") {
    let query = supabase
      .from("listings")
      .select("id, title, status, price, rooms, area_sqm, settlement, street, deal_type, property_type")
      .order("created_at", { ascending: false })
      .limit(limitOf(args));

    const text = str(args, "query");
    const status = str(args, "status");
    const settlement = str(args, "settlement");
    const minPrice = numberOf(args, "min_price");
    const maxPrice = numberOf(args, "max_price");
    const minRooms = numberOf(args, "min_rooms");
    const maxRooms = numberOf(args, "max_rooms");

    if (text) {
      const like = `%${text}%`;
      query = query.or(`title.ilike.${like},street.ilike.${like},settlement.ilike.${like}`);
    }
    if (status && LISTING_STATUS_VALUES.includes(status)) query = query.eq("status", status);
    if (settlement) query = query.ilike("settlement", `%${settlement}%`);
    if (minPrice != null) query = query.gte("price", minPrice);
    if (maxPrice != null) query = query.lte("price", maxPrice);
    if (minRooms != null) query = query.gte("rooms", minRooms);
    if (maxRooms != null) query = query.lte("rooms", maxRooms);

    const { data, error } = await query;
    if (error) {
      console.error("Assistant read tool failed:", error);
      return { error: "Nepavyko gauti duomenų." };
    }
    return {
      listings: (data ?? []).map((l) => ({
        id: l.id,
        pavadinimas: l.title,
        būsena: LISTING_STATUS_LABELS[l.status as string] ?? l.status,
        kaina: l.price,
        kambariai: l.rooms,
        plotas: l.area_sqm,
        miestas: l.settlement,
        gatvė: l.street,
        sandorio_tipas: l.deal_type,
      })),
    };
  }

  if (name === "search_deals") {
    let query = supabase
      .from("deals")
      .select("id, deal_type, deal_date, final_price, commission_amount, notes, listing_id, client_id")
      .order("deal_date", { ascending: false })
      .limit(limitOf(args, 25));

    const from = str(args, "date_from");
    const to = str(args, "date_to");
    if (from) query = query.gte("deal_date", from);
    if (to) query = query.lte("deal_date", to);

    const { data, error } = await query;
    if (error) {
      console.error("Assistant read tool failed:", error);
      return { error: "Nepavyko gauti duomenų." };
    }

    const rows = data ?? [];
    const sum = (pick: (row: (typeof rows)[number]) => unknown) =>
      rows.reduce((total, row) => total + Number(pick(row) ?? 0), 0);

    return {
      deals: rows.map((d) => ({
        id: d.id,
        data: d.deal_date,
        tipas: d.deal_type === "rent" ? "nuoma" : "pardavimas",
        kaina: d.final_price,
        komisas: d.commission_amount,
        pastabos: d.notes,
        listing_id: d.listing_id,
        client_id: d.client_id,
      })),
      iš_viso_sandorių: rows.length,
      kainų_suma: sum((d) => d.final_price),
      komiso_suma: sum((d) => d.commission_amount),
    };
  }

  return { error: `Nežinomas įrankis: ${name}` };
}

// ---------------------------------------------------------------------------
// Write tools — proposed to the broker, executed only after confirmation.
// ---------------------------------------------------------------------------

export const WRITE_TOOLS: Anthropic.Tool[] = [
  tool(
    "create_task",
    "Sukuria naują užduotį brokeriui. Pradžios laikas privalomas — jei brokeris jo nepasakė, paklausk.",
    {
      title: { type: "string", description: "Užduoties pavadinimas." },
      start_time: { type: "string", description: "Pradžia Lietuvos laiku, formatu YYYY-MM-DDTHH:MM." },
      end_time: { type: "string", description: "Pabaiga, formatu YYYY-MM-DDTHH:MM." },
      description: { type: "string", description: "Aprašymas." },
      location: { type: "string", description: "Vieta." },
      priority: { type: "string", description: "Prioritetas.", enum: PRIORITY_VALUES },
      task_type: { type: "string", description: "Užduoties tipas.", enum: TASK_TYPE_VALUES },
      client_id: { type: "string", description: "Susieto kliento ID iš search_clients." },
      listing_id: { type: "string", description: "Susieto objekto ID iš search_listings." },
    },
    ["title", "start_time"],
  ),
  tool(
    "update_task",
    "Pakeičia jau esamą užduotį: perkelia ją į kitą laiką, pervadina, pakeičia prioritetą, tipą, vietą, aprašymą ar susietą klientą/objektą. " +
      "Kai brokeris prašo perkelti, nukelti ar pakeisti užduoties laiką — naudok būtent šį įrankį, o ne create_task: " +
      "užduotis lieka ta pati, tik su nauju laiku. Siųsk tik tuos laukus, kuriuos keiti. Užduoties ID gauk per search_tasks.",
    {
      task_id: { type: "string", description: "Užduoties ID iš search_tasks." },
      start_time: { type: "string", description: "Nauja pradžia Lietuvos laiku, formatu YYYY-MM-DDTHH:MM." },
      end_time: { type: "string", description: "Nauja pabaiga, formatu YYYY-MM-DDTHH:MM." },
      title: { type: "string", description: "Naujas pavadinimas." },
      description: { type: "string", description: "Naujas aprašymas." },
      location: { type: "string", description: "Vieta." },
      priority: { type: "string", description: "Prioritetas.", enum: PRIORITY_VALUES },
      task_type: { type: "string", description: "Užduoties tipas.", enum: TASK_TYPE_VALUES },
      client_id: { type: "string", description: "Susieto kliento ID iš search_clients." },
      listing_id: { type: "string", description: "Susieto objekto ID iš search_listings." },
    },
    ["task_id"],
  ),
  tool(
    "delete_task",
    "Negrįžtamai ištrina užduotį. Naudok, kai brokeris prašo ištrinti ar panaikinti užduotį — nesiūlyk vietoj to " +
      "pažymėti jos atlikta. Užduoties ID gauk per search_tasks.",
    { task_id: { type: "string", description: "Užduoties ID iš search_tasks." } },
    ["task_id"],
  ),
  tool(
    "set_task_status",
    "Pakeičia užduoties būseną (atlikta / neatlikta). Užduoties ID gauk per search_tasks. " +
      "Laikui pakeisti naudok update_task, o ištrynimui — delete_task.",
    {
      task_id: { type: "string", description: "Užduoties ID." },
      status: { type: "string", description: "Nauja būsena.", enum: TASK_STATUS_VALUES },
    },
    ["task_id", "status"],
  ),
  tool("create_client", "Sukuria naują klientą (kontaktą).", {
    first_name: { type: "string", description: "Vardas." },
    last_name: { type: "string", description: "Pavardė." },
    company_name: { type: "string", description: "Įmonės pavadinimas, jei tai juridinis asmuo." },
    phone: { type: "string", description: "Telefonas." },
    email: { type: "string", description: "El. paštas." },
    address: { type: "string", description: "Adresas." },
    comment: { type: "string", description: "Pastaba apie klientą." },
  }),
  tool(
    "update_client",
    "Pakeičia esamo kliento duomenis. Siųsk tik tuos laukus, kuriuos keiti; tuščia reikšmė lauką išvalo. " +
      "Kliento ID gauk per search_clients.",
    {
      client_id: { type: "string", description: "Kliento ID iš search_clients." },
      first_name: { type: "string", description: "Vardas." },
      last_name: { type: "string", description: "Pavardė." },
      company_name: { type: "string", description: "Įmonės pavadinimas." },
      position: { type: "string", description: "Pareigos." },
      phone: { type: "string", description: "Telefonas." },
      email: { type: "string", description: "El. paštas." },
      address: { type: "string", description: "Adresas." },
      birthday: { type: "string", description: "Gimimo data (YYYY-MM-DD)." },
      comment: { type: "string", description: "Pastaba apie klientą (pakeičia visą pastabą)." },
    },
    ["client_id"],
  ),
  tool(
    "delete_client",
    "Negrįžtamai ištrina klientą. Naudok tik kai brokeris aiškiai prašo ištrinti klientą. Kliento ID gauk per search_clients.",
    { client_id: { type: "string", description: "Kliento ID iš search_clients." } },
    ["client_id"],
  ),
  tool(
    "set_listing_status",
    "Pakeičia NT objekto būseną (pvz. pristabdo, rezervuoja ar archyvuoja). Objekto ID gauk per search_listings.",
    {
      listing_id: { type: "string", description: "Objekto ID." },
      status: { type: "string", description: "Nauja būsena.", enum: LISTING_STATUS_VALUES },
    },
    ["listing_id", "status"],
  ),
  tool(
    "update_listing",
    "Pakeičia NT objekto duomenis: kainą, pavadinimą, aprašymą, kambarius, plotą, aukštą, metus. " +
      "Siųsk tik tuos laukus, kuriuos keiti. Būsenai keisti naudok set_listing_status. Objekto ID gauk per search_listings.",
    {
      listing_id: { type: "string", description: "Objekto ID." },
      title: { type: "string", description: "Naujas pavadinimas." },
      description: { type: "string", description: "Naujas skelbimo aprašymas (pakeičia visą tekstą)." },
      price: { type: "number", description: "Nauja kaina eurais." },
      rooms: { type: "number", description: "Kambarių skaičius." },
      area_sqm: { type: "number", description: "Plotas kv. m." },
      floor: { type: "number", description: "Aukštas." },
      floors_total: { type: "number", description: "Aukštų skaičius pastate." },
      year_built: { type: "number", description: "Statybos metai." },
    },
    ["listing_id"],
  ),
  tool(
    "create_deal",
    "Užregistruoja įvykusį sandorį. Jei nurodomas objektas, jis bus pažymėtas kaip parduotas arba išnuomotas.",
    {
      deal_type: { type: "string", description: "Sandorio tipas.", enum: ["sale", "rent"] },
      listing_id: { type: "string", description: "Objekto ID iš search_listings." },
      client_id: { type: "string", description: "Kliento ID iš search_clients." },
      final_price: { type: "number", description: "Faktinė kaina (nuomai — mėnesio kaina)." },
      commission_amount: { type: "number", description: "Komisinis atlygis eurais." },
      deal_date: { type: "string", description: "Sandorio data (YYYY-MM-DD). Numatyta — šiandien." },
      notes: { type: "string", description: "Pastabos." },
    },
    ["deal_type"],
  ),
  tool(
    "update_deal",
    "Pakeičia užregistruoto sandorio sumas, datą ar pastabas. Siųsk tik tuos laukus, kuriuos keiti. Sandorio ID gauk per search_deals.",
    {
      deal_id: { type: "string", description: "Sandorio ID iš search_deals." },
      final_price: { type: "number", description: "Faktinė kaina." },
      commission_amount: { type: "number", description: "Komisinis atlygis eurais." },
      deal_date: { type: "string", description: "Sandorio data (YYYY-MM-DD)." },
      notes: { type: "string", description: "Pastabos." },
    },
    ["deal_id"],
  ),
  tool(
    "delete_deal",
    "Negrįžtamai ištrina sandorį. Sandorio ID gauk per search_deals.",
    { deal_id: { type: "string", description: "Sandorio ID iš search_deals." } },
    ["deal_id"],
  ),
  tool(
    "add_comment",
    "Prideda komentarą prie užduoties, objekto ar kliento (jis matomas jų komentarų skiltyje).",
    {
      entity_type: { type: "string", description: "Prie ko komentuojama.", enum: COMMENT_ENTITIES },
      entity_id: { type: "string", description: "Užduoties, objekto ar kliento ID." },
      body: { type: "string", description: "Komentaro tekstas." },
    },
    ["entity_type", "entity_id", "body"],
  ),
];

export const WRITE_TOOL_NAMES = new Set(WRITE_TOOLS.map((t) => t.name));

// Changes that can't be undone get a red line on the confirmation card.
export const DESTRUCTIVE_TOOL_NAMES = new Set(["delete_task", "delete_client", "delete_deal"]);

// The record a write tool is about to change, looked up so the confirmation
// card can name it. A record the broker may not see returns nothing, and
// the card simply shows no name — the write itself is still checked by RLS.
async function recordLabel(args: Args): Promise<string | null> {
  const supabase = await createClient();

  const taskId = str(args, "task_id");
  if (taskId) {
    const { data } = await supabase.from("tasks").select("title, start_time").eq("id", taskId).maybeSingle();
    if (!data) return null;
    return data.start_time ? `${data.title} (${shortDateTime(data.start_time as string)})` : (data.title as string);
  }

  const clientId = str(args, "client_id");
  if (clientId) {
    const { data } = await supabase
      .from("clients")
      .select("first_name, last_name, company_name")
      .eq("id", clientId)
      .maybeSingle();
    return data ? clientName(data) : null;
  }

  const listingId = str(args, "listing_id");
  if (listingId) {
    const { data } = await supabase.from("listings").select("title").eq("id", listingId).maybeSingle();
    return (data?.title as string | undefined) ?? null;
  }

  const dealId = str(args, "deal_id");
  if (dealId) {
    const { data } = await supabase
      .from("deals")
      .select("deal_type, deal_date, final_price")
      .eq("id", dealId)
      .maybeSingle();
    if (!data) return null;
    const kind = data.deal_type === "rent" ? "Nuoma" : "Pardavimas";
    return [kind, data.deal_date, data.final_price != null ? `${data.final_price} €` : null].filter(Boolean).join(", ");
  }

  return null;
}

// What the broker sees on the confirmation card. Deliberately built from the
// arguments themselves, so the card can't describe one thing while the tool
// does another.
export async function describeWriteTool(name: string, args: Args): Promise<string> {
  const lines: string[] = [];
  const add = (label: string, value: unknown) => {
    if (value === null || value === undefined || value === "") return;
    lines.push(`${label}: ${value}`);
  };
  // For partial updates: a field sent empty is shown as being cleared.
  const change = (label: string, key: string, format: (v: string) => string = (v) => v) => {
    if (!has(args, key)) return;
    const value = args[key];
    const text = value === null || value === undefined ? "" : String(value).trim();
    lines.push(`${label}: ${text ? format(text) : "(išvalyti)"}`);
  };
  const dateTime = (v: string) => v.replace("T", " ");

  switch (name) {
    case "create_task":
      lines.push("Sukurti užduotį");
      add("Pavadinimas", str(args, "title"));
      add("Pradžia", str(args, "start_time")?.replace("T", " "));
      add("Pabaiga", str(args, "end_time")?.replace("T", " "));
      add("Tipas", TASK_TYPE_LABELS[str(args, "task_type") ?? ""] ?? null);
      add("Prioritetas", PRIORITY_LABELS[str(args, "priority") ?? ""] ?? null);
      add("Vieta", str(args, "location"));
      add("Aprašymas", str(args, "description"));
      break;
    case "update_task":
      lines.push(str(args, "start_time") ? "Perkelti užduotį" : "Pakeisti užduotį");
      add("Užduotis", await recordLabel(args));
      change("Naujas laikas", "start_time", dateTime);
      change("Nauja pabaiga", "end_time", dateTime);
      change("Naujas pavadinimas", "title");
      change("Vieta", "location");
      change("Tipas", "task_type", (v) => TASK_TYPE_LABELS[v] ?? v);
      change("Prioritetas", "priority", (v) => PRIORITY_LABELS[v] ?? v);
      change("Aprašymas", "description");
      break;
    case "delete_task":
      lines.push("Ištrinti užduotį negrįžtamai");
      add("Užduotis", await recordLabel(args));
      break;
    case "set_task_status":
      lines.push("Pakeisti užduoties būseną");
      add("Užduotis", await recordLabel(args));
      add("Nauja būsena", STATUS_LABELS[str(args, "status") ?? ""] ?? str(args, "status"));
      break;
    case "create_client":
      lines.push("Sukurti klientą");
      add("Vardas", [str(args, "first_name"), str(args, "last_name")].filter(Boolean).join(" ") || null);
      add("Įmonė", str(args, "company_name"));
      add("Telefonas", str(args, "phone"));
      add("El. paštas", str(args, "email"));
      add("Adresas", str(args, "address"));
      add("Pastaba", str(args, "comment"));
      break;
    case "update_client":
      lines.push("Pakeisti kliento duomenis");
      add("Klientas", await recordLabel(args));
      change("Vardas", "first_name");
      change("Pavardė", "last_name");
      change("Įmonė", "company_name");
      change("Pareigos", "position");
      change("Telefonas", "phone");
      change("El. paštas", "email");
      change("Adresas", "address");
      change("Gimimo data", "birthday");
      change("Pastaba", "comment");
      break;
    case "delete_client":
      lines.push("Ištrinti klientą negrįžtamai");
      add("Klientas", await recordLabel(args));
      break;
    case "set_listing_status":
      lines.push("Pakeisti objekto būseną");
      add("Objektas", await recordLabel(args));
      add("Nauja būsena", LISTING_STATUS_LABELS[str(args, "status") ?? ""] ?? str(args, "status"));
      break;
    case "update_listing":
      lines.push("Pakeisti objekto duomenis");
      add("Objektas", await recordLabel(args));
      change("Kaina", "price", (v) => `${v} €`);
      change("Pavadinimas", "title");
      change("Kambariai", "rooms");
      change("Plotas", "area_sqm", (v) => `${v} m²`);
      change("Aukštas", "floor");
      change("Aukštų sk.", "floors_total");
      change("Statybos metai", "year_built");
      change("Aprašymas", "description");
      break;
    case "create_deal":
      lines.push("Užregistruoti sandorį");
      add("Tipas", str(args, "deal_type") === "rent" ? "Nuoma" : "Pardavimas");
      add("Objektas", await recordLabel({ listing_id: args.listing_id }));
      add("Kaina", numberOf(args, "final_price"));
      add("Komisas", numberOf(args, "commission_amount"));
      add("Data", str(args, "deal_date"));
      add("Pastabos", str(args, "notes"));
      break;
    case "update_deal":
      lines.push("Pakeisti sandorį");
      add("Sandoris", await recordLabel(args));
      change("Kaina", "final_price", (v) => `${v} €`);
      change("Komisas", "commission_amount", (v) => `${v} €`);
      change("Data", "deal_date");
      change("Pastabos", "notes");
      break;
    case "delete_deal":
      lines.push("Ištrinti sandorį negrįžtamai");
      add("Sandoris", await recordLabel(args));
      break;
    case "add_comment": {
      lines.push("Pridėti komentarą");
      const entity = str(args, "entity_type");
      const id = str(args, "entity_id");
      const key = entity === "task" ? "task_id" : entity === "client" ? "client_id" : "listing_id";
      add(entity === "task" ? "Užduotis" : entity === "client" ? "Klientas" : "Objektas", id ? await recordLabel({ [key]: id }) : null);
      add("Tekstas", str(args, "body"));
      break;
    }
    default:
      lines.push(`Veiksmas: ${name}`);
  }

  return lines.join("\n");
}

export type WriteResult = { ok: true; message: string } | { ok: false; error: string };

function formDataOf(entries: Record<string, string | null>) {
  const formData = new FormData();
  for (const [key, value] of Object.entries(entries)) {
    if (value !== null && value !== "") formData.set(key, value);
  }
  return formData;
}

// The signed-in broker's org, for the writes that insert rows directly.
async function orgContext() {
  const user = await getAuthUser();
  if (!user) return null;

  const supabase = await createClient();
  const { data: profile } = await supabase.from("profiles").select("org_id").eq("id", user.id).single();
  if (!profile?.org_id) return null;

  return { supabase, user, orgId: profile.org_id as string };
}

// Text fields of a partial update: only keys the model sent, "" clears.
function textChanges(args: Args, keys: string[]) {
  const fields: Record<string, string | null> = {};
  for (const key of keys) {
    if (has(args, key)) fields[key] = str(args, key);
  }
  return fields;
}

// Numeric fields of a partial update; negative or non-numeric values are
// dropped rather than stored, like the forms do.
function numberChanges(args: Args, keys: string[]) {
  const fields: Record<string, number | null> = {};
  for (const key of keys) {
    if (!has(args, key)) continue;
    const n = numberOf(args, key);
    if (args[key] === null || args[key] === "") fields[key] = null;
    else if (n != null && n >= 0) fields[key] = n;
  }
  return fields;
}

async function guarded(run: () => Promise<WriteResult>): Promise<WriteResult> {
  try {
    return await run();
  } catch (err) {
    console.error("Assistant write tool failed:", err);
    return { ok: false, error: err instanceof Error && err.message ? err.message : "Nepavyko atlikti veiksmo." };
  }
}

export async function runWriteTool(name: string, args: Args): Promise<WriteResult> {
  return guarded(() => runWriteToolUnguarded(name, args));
}

async function runWriteToolUnguarded(name: string, args: Args): Promise<WriteResult> {
  if (name === "create_task") {
    const title = str(args, "title");
    const start = str(args, "start_time");
    if (!title) return { ok: false, error: "Trūksta užduoties pavadinimo." };
    if (!start) return { ok: false, error: "Trūksta pradžios laiko." };

    const taskType = str(args, "task_type");
    const result = await createTask(
      formDataOf({
        title,
        start_time: start,
        end_time: str(args, "end_time"),
        description: str(args, "description"),
        location: str(args, "location"),
        priority: str(args, "priority") ?? "medium",
        task_type: taskType && TASK_TYPE_VALUES.includes(taskType) ? taskType : null,
        status: "todo",
        term: "short",
        client_id: str(args, "client_id"),
        listing_id: str(args, "listing_id"),
      }),
    );
    return result?.error ? { ok: false, error: result.error } : { ok: true, message: `Užduotis „${title}“ sukurta.` };
  }

  if (name === "update_task") {
    const taskId = str(args, "task_id");
    if (!taskId) return { ok: false, error: "Trūksta užduoties ID." };

    const start = str(args, "start_time");
    const end = str(args, "end_time");
    const editable = ["title", "description", "location", "priority", "task_type", "client_id", "listing_id"];
    const changes = textChanges(args, editable);

    if (changes.title === null) return { ok: false, error: "Pavadinimas negali būti tuščias." };
    // A task always has a priority, so it can be changed but not cleared.
    if ("priority" in changes && !PRIORITY_VALUES.includes(changes.priority ?? "")) delete changes.priority;
    if (changes.task_type && !TASK_TYPE_VALUES.includes(changes.task_type)) delete changes.task_type;

    if (!start && !end && Object.keys(changes).length === 0) {
      return { ok: false, error: "Nenurodyta, ką keisti užduotyje." };
    }

    // Moving a task keeps its length: without this, a task that ran 11:00–
    // 12:00 and is moved to 14:00 would keep an end time before its start.
    let shiftedEnd: string | null = null;
    if (start && !end) {
      const supabase = await createClient();
      const { data: current } = await supabase
        .from("tasks")
        .select("start_time, end_time")
        .eq("id", taskId)
        .maybeSingle();

      if (current?.end_time && current.start_time) {
        const duration =
          new Date(current.end_time as string).getTime() - new Date(current.start_time as string).getTime();
        const newStart = parseZonedDateTime(start);
        if (!Number.isNaN(newStart.getTime()) && duration > 0) {
          shiftedEnd = zonedDateTimeLocalValue(new Date(newStart.getTime() + duration));
        }
      }
    }

    // updateTask writes only the fields the form actually carries, so a
    // reschedule leaves the task's links, sharing and status untouched. A
    // field being cleared is sent as an empty value, which it stores as null.
    const formData = new FormData();
    formData.set("task_id", taskId);
    if (start) formData.set("start_time", start);
    if (end ?? shiftedEnd) formData.set("end_time", (end ?? shiftedEnd) as string);
    for (const [key, value] of Object.entries(changes)) formData.set(key, value ?? "");

    const result = await updateTask(formData);

    return result?.error
      ? { ok: false, error: result.error }
      : { ok: true, message: start ? `Užduotis perkelta į ${start.replace("T", " ")}.` : "Užduotis pakeista." };
  }

  if (name === "delete_task") {
    const taskId = str(args, "task_id");
    if (!taskId) return { ok: false, error: "Trūksta užduoties ID." };

    const result = await deleteTask(formDataOf({ task_id: taskId }));
    return result?.error ? { ok: false, error: result.error } : { ok: true, message: "Užduotis ištrinta." };
  }

  if (name === "set_task_status") {
    const taskId = str(args, "task_id");
    const status = str(args, "status");
    if (!taskId || !status || !TASK_STATUS_VALUES.includes(status)) {
      return { ok: false, error: "Trūksta užduoties ID arba būsena netinkama." };
    }
    const result = await updateTaskStatus(taskId, status);
    return result?.error
      ? { ok: false, error: result.error }
      : { ok: true, message: `Užduoties būsena pakeista į „${STATUS_LABELS[status] ?? status}“.` };
  }

  if (name === "create_client") {
    const first = str(args, "first_name");
    const last = str(args, "last_name");
    const company = str(args, "company_name");
    if (!first && !last && !company) {
      return { ok: false, error: "Klientui reikia bent vardo, pavardės arba įmonės pavadinimo." };
    }

    // Inserted here rather than through createClientRecord, which redirects
    // to the new client's page — the assistant has to stay on the page it
    // was opened from.
    const ctx = await orgContext();
    if (!ctx) return { ok: false, error: "Paskyra nepriklauso jokiai organizacijai." };

    const { error } = await ctx.supabase.from("clients").insert({
      org_id: ctx.orgId,
      created_by: ctx.user.id,
      first_name: first,
      last_name: last,
      company_name: company,
      // Stored in the same +370… form as every other number, so search and
      // duplicate checks find it.
      phone: normalizePhone(str(args, "phone")),
      email: str(args, "email"),
      address: str(args, "address"),
      comment: str(args, "comment"),
    });

    if (error) throw dbError(error);
    revalidatePath("/dashboard/clients");
    return { ok: true, message: `Klientas „${clientName({ first_name: first, last_name: last, company_name: company })}“ sukurtas.` };
  }

  if (name === "update_client") {
    const clientId = str(args, "client_id");
    if (!clientId) return { ok: false, error: "Trūksta kliento ID." };

    const fields: Record<string, string | null> = textChanges(args, [
      "first_name",
      "last_name",
      "company_name",
      "position",
      "email",
      "address",
      "birthday",
      "comment",
    ]);
    if (has(args, "phone")) fields.phone = normalizePhone(str(args, "phone"));
    if (Object.keys(fields).length === 0) return { ok: false, error: "Nenurodyta, ką keisti kliente." };

    // Same rule as the client form: a contact has to keep some name.
    const supabase = await createClient();
    const { data: current } = await supabase
      .from("clients")
      .select("first_name, last_name, company_name")
      .eq("id", clientId)
      .maybeSingle();
    if (!current) return { ok: false, error: "Klientas nerastas." };
    const merged = { ...current, ...fields } as { first_name: string | null; last_name: string | null; company_name: string | null };
    if (!merged.first_name && !merged.last_name && !merged.company_name) {
      return { ok: false, error: "Klientui reikia bent vardo, pavardės arba įmonės pavadinimo." };
    }

    // Zero rows back means the database refused: only the client's creator
    // may edit it.
    const { data: updated, error } = await supabase.from("clients").update(fields).eq("id", clientId).select("id");
    if (error) throw dbError(error);
    if (!updated || updated.length === 0) return { ok: false, error: "Redaguoti gali tik klientą sukūręs brokeris." };

    revalidatePath("/dashboard/clients");
    revalidatePath(`/dashboard/clients/${clientId}`);
    return { ok: true, message: `Kliento „${clientName(merged)}“ duomenys pakeisti.` };
  }

  if (name === "delete_client") {
    const clientId = str(args, "client_id");
    if (!clientId) return { ok: false, error: "Trūksta kliento ID." };

    // Not deleteClientRecord: it redirects to the client list, and the
    // assistant has to stay on the page it was opened from.
    const supabase = await createClient();
    const { data: deleted, error } = await supabase.from("clients").delete().eq("id", clientId).select("id");
    if (error) throw dbError(error);
    if (!deleted || deleted.length === 0) return { ok: false, error: "Ištrinti gali tik klientą sukūręs brokeris." };

    revalidatePath("/dashboard/clients");
    return { ok: true, message: "Klientas ištrintas." };
  }

  if (name === "set_listing_status") {
    const listingId = str(args, "listing_id");
    const status = str(args, "status");
    if (!listingId || !status || !LISTING_STATUS_VALUES.includes(status)) {
      return { ok: false, error: "Trūksta objekto ID arba būsena netinkama." };
    }
    const result = await updateListingStatus(formDataOf({ listing_id: listingId, status }));
    if (result?.error) return { ok: false, error: result.error };
    return { ok: true, message: `Objekto būsena pakeista į „${LISTING_STATUS_LABELS[status] ?? status}“.` };
  }

  if (name === "update_listing") {
    const listingId = str(args, "listing_id");
    if (!listingId) return { ok: false, error: "Trūksta objekto ID." };

    const fields: Record<string, string | number | null> = {
      ...textChanges(args, ["title", "description"]),
      ...numberChanges(args, ["price", "rooms", "area_sqm", "floors_total", "year_built"]),
    };
    // A floor can be below ground, so it's the one number allowed negative.
    if (has(args, "floor")) fields.floor = numberOf(args, "floor");
    if (fields.title === null) return { ok: false, error: "Pavadinimas privalomas." };
    if (Object.keys(fields).length === 0) return { ok: false, error: "Nenurodyta, ką keisti objekte." };

    const ctx = await orgContext();
    if (!ctx) return { ok: false, error: "Paskyra nepriklauso jokiai organizacijai." };

    // Written directly rather than through updateListing, which replaces
    // every field from a full form. A price change is still recorded in the
    // history by the database trigger.
    const { data: updated, error } = await ctx.supabase
      .from("listings")
      .update(fields)
      .eq("id", listingId)
      .eq("org_id", ctx.orgId)
      .select("id");
    if (error) throw dbError(error);
    if (!updated || updated.length === 0) {
      return {
        ok: false,
        error: "Tai gali daryti tik objekto kūrėjas, jo pridėti redaktoriai ir agentūros savininkas.",
      };
    }

    revalidatePath("/dashboard/listings");
    revalidatePath(`/dashboard/listings/${listingId}`);
    return { ok: true, message: "Objekto duomenys pakeisti." };
  }

  if (name === "create_deal") {
    const dealType = str(args, "deal_type") === "rent" ? "rent" : "sale";
    const price = numberOf(args, "final_price");
    const commission = numberOf(args, "commission_amount");

    const result = await createDeal(
      formDataOf({
        deal_type: dealType,
        listing_id: str(args, "listing_id"),
        client_id: str(args, "client_id"),
        final_price: price != null ? String(price) : null,
        commission_amount: commission != null ? String(commission) : null,
        deal_date: str(args, "deal_date"),
        notes: str(args, "notes"),
      }),
    );
    return result?.error ? { ok: false, error: result.error } : { ok: true, message: "Sandoris užregistruotas." };
  }

  if (name === "update_deal") {
    const dealId = str(args, "deal_id");
    if (!dealId) return { ok: false, error: "Trūksta sandorio ID." };

    const fields: Record<string, string | number | null> = {
      ...textChanges(args, ["notes"]),
      ...numberChanges(args, ["final_price", "commission_amount"]),
    };
    const date = str(args, "deal_date");
    if (date) fields.deal_date = date;
    if (Object.keys(fields).length === 0) return { ok: false, error: "Nenurodyta, ką keisti sandoryje." };

    // Not updateDeal, which rewrites every amount from a full form; the
    // deal type (and with it the listing's status) is left alone here.
    const supabase = await createClient();
    const { data: updated, error } = await supabase.from("deals").update(fields).eq("id", dealId).select("id");
    if (error) throw dbError(error);
    if (!updated || updated.length === 0) return { ok: false, error: "Redaguoti galima tik savo sandorius." };

    revalidatePath("/dashboard/deals");
    return { ok: true, message: "Sandoris pakeistas." };
  }

  if (name === "delete_deal") {
    const dealId = str(args, "deal_id");
    if (!dealId) return { ok: false, error: "Trūksta sandorio ID." };

    const result = await deleteDeal(formDataOf({ id: dealId }));
    return result?.error ? { ok: false, error: result.error } : { ok: true, message: "Sandoris ištrintas." };
  }

  if (name === "add_comment") {
    const entityType = str(args, "entity_type");
    const entityId = str(args, "entity_id");
    const body = str(args, "body");
    if (!entityType || !COMMENT_ENTITIES.includes(entityType) || !entityId || !body) {
      return { ok: false, error: "Trūksta komentaro teksto arba nenurodyta, prie ko jis rašomas." };
    }

    const path =
      entityType === "task"
        ? "/dashboard/tasks"
        : entityType === "client"
          ? `/dashboard/clients/${entityId}`
          : `/dashboard/listings/${entityId}`;

    const result = await createComment(
      formDataOf({ entity_type: entityType, entity_id: entityId, body, revalidate_path: path }),
    );
    return result?.error ? { ok: false, error: result.error } : { ok: true, message: "Komentaras pridėtas." };
  }

  return { ok: false, error: `Nežinomas veiksmas: ${name}` };
}
