// Tipos de las tablas de Akos que usa el panel (ver supabase/schema.sql).

export type Profile = {
  id: string;
  full_name: string;
  email: string;
  phone: string;
  avatar_path: string | null;
  is_admin: boolean;
  blocked: boolean;
  terms_accepted_at: string | null;
  created_at: string;
};

export type Plan = {
  id: string;
  name: string;
  price_mxn: number;
  billing_interval: "month" | "year";
  search_boost: number;
  features: string[];
  active: boolean;
  sort: number;
};

export type Category = {
  id: string;
  parent_id: string | null;
  slug: string;
  name: string;
  icon: string;
  sort: number;
  active: boolean;
  /** Pide cédula o certificado (solo en categorías de nivel 1; las subcategorías lo heredan). */
  requires_license: boolean;
  created_at: string;
};

export type Mode = "local" | "domicilio" | "en_linea";

export type Pro = {
  id: string;
  owner_id: string;
  kind: "persona" | "negocio";
  name: string;
  headline: string;
  about: string;
  avatar_path: string | null;
  cover_path: string | null;
  phone: string;
  whatsapp: string;
  public_email: string;
  website: string;
  instagram: string;
  facebook: string;
  license: string;
  years_experience: number;
  address: string;
  city: string;
  lat: number;
  lng: number;
  show_exact_location: boolean;
  timezone: string;
  modes: Mode[];
  home_radius_km: number;
  travel_min: number;
  auto_accept: boolean;
  plan: string;
  plan_until: string | null;
  verified: boolean;
  /** Dijo «mi profesión no tiene especialidad» aunque su categoría tenga subcategorías. */
  no_specialty: boolean;
  active: boolean;
  suspended: boolean;
  rating_avg: number;
  rating_count: number;
  created_at: string;
};

export type Service = {
  id: string;
  pro_id: string;
  category_id: string | null;
  name: string;
  description: string;
  price_type: "fijo" | "desde" | "cotizar";
  price: number | null;
  duration_min: number;
  modes: Mode[];
  active: boolean;
};

export type Appointment = {
  id: string;
  pro_id: string;
  client_id: string | null;
  client_name: string;
  client_phone: string;
  service_name: string;
  price_type: string;
  price: number | null;
  final_price: number | null;
  starts_at: string;
  ends_at: string;
  mode: Mode;
  address: string;
  status: string;
  respond_by: string | null;
  responded_at: string | null;
  notes: string;
  pro_message: string;
  client_attended_at: string | null;
  cancel_reason: string;
  completed_at: string | null;
  created_at: string;
};

export type Review = {
  id: string;
  appointment_id: string;
  client_id: string;
  pro_id: string;
  rating: number;
  comment: string;
  reply: string;
  replied_at: string | null;
  hidden: boolean;
  created_at: string;
};

export type Report = {
  id: string;
  reporter_id: string | null;
  pro_id: string | null;
  review_id: string | null;
  reason: string;
  status: "abierto" | "resuelto" | "descartado";
  admin_note: string;
  created_at: string;
};

/** «No encuentro mi profesión / especialidad». parent_id null = profesión nueva; con valor = especialidad de esa categoría. */
export type CategoryRequest = {
  id: string;
  pro_id: string;
  parent_id: string | null;
  name: string;
  note: string;
  status: "pendiente" | "aprobada" | "rechazada";
  category_id: string | null;
  admin_note: string;
  created_at: string;
  resolved_at: string | null;
};

export type DocKind = "foto_titular" | "identificacion" | "cedula" | "certificado" | "otro";

/** Documento de verificación en el bucket privado "docs". */
export type ProDocument = {
  id: string;
  pro_id: string;
  kind: DocKind;
  label: string;
  path: string;
  status: "pendiente" | "aprobado" | "rechazado";
  admin_note: string;
  created_at: string;
  reviewed_at: string | null;
};
