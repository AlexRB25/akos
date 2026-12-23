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
  /** Líneas extra de texto en la página de precios. */
  features: string[];
  active: boolean;
  sort: number;
  /** {"fotos": 10, "servicios": true}: número = cuántos, true = ilimitado/incluido; sin la clave = no lo incluye. */
  benefits: Record<string, number | boolean>;
  description: string;
  stripe_product_id: string | null;
  stripe_price_id: string | null;
  stripe_synced_at: string | null;
};

/** Catálogo de beneficios; system = lo aplica Akos (límites reales), los demás solo se muestran. */
export type PlanFeature = {
  key: string;
  name: string;
  kind: "si_no" | "cantidad";
  unit: string;
  description: string;
  system: boolean;
  sort: number;
  active: boolean;
};

export type AppSettings = {
  id: number;
  trial_days: number;
  referral_credits: number;
  credits_per_month: number;
  promo_review: boolean;
  promo_max_radius_km: number;
  updated_at: string;
};

export type TrialExtension = {
  id: string;
  pro_id: string;
  reason: string;
  status: "pendiente" | "aprobada" | "rechazada";
  days: number | null;
  admin_note: string;
  created_at: string;
  resolved_at: string | null;
};

export type Promo = {
  id: string;
  pro_id: string;
  title: string;
  body: string;
  image_path: string;
  radius_km: number;
  starts_on: string;
  ends_on: string | null;
  status: "pendiente" | "aprobada" | "rechazada";
  admin_note: string;
  paused: boolean;
  clicks: number;
  created_at: string;
  updated_at: string;
  reviewed_at: string | null;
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
  /** Imagen de la tarjeta en el inicio de la app (bucket media); vacía = se usa el ícono. */
  image_path?: string;
  /** Nombre en otros idiomas para las apps: { en: "Plumbers" }. */
  names?: Record<string, string>;
  created_at: string;
};

/** Espacio del carrusel del inicio (oferta, descuento, noticia o anuncio), por zona o en todas. */
export type Banner = {
  id: string;
  kind: "oferta" | "descuento" | "noticia" | "anuncio";
  title: string;
  body: string;
  image_path: string;
  pro_id: string | null;
  url: string;
  zone_name: string;
  lat: number | null;
  lng: number | null;
  radius_km: number;
  sponsor: string;
  price_mxn: number;
  starts_on: string;
  ends_on: string | null;
  sort: number;
  active: boolean;
  clicks: number;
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
  /** Fin de la prueba gratis; null = sin vencimiento. */
  trial_until: string | null;
  credits: number;
  ref_code: string | null;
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
