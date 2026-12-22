// Filas de la base (supabase/schema.sql).

export type Mode = "local" | "domicilio" | "en_linea";
export type PriceType = "fijo" | "desde" | "cotizar";
export type AppointmentStatus = "pendiente" | "aceptada" | "rechazada" | "cancelada" | "expirada" | "completada" | "no_asistio";

export type Profile = {
  id: string;
  full_name: string;
  email: string;
  phone: string;
  avatar_path: string | null;
  is_admin: boolean;
  blocked: boolean;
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
  /** Imagen de la tarjeta (bucket media); vacía = se usa el ícono. */
  image_path?: string;
};

/** Fila de carousel: espacio del administrador (banner) o promoción de un profesional cercano. */
export type CarouselItem = {
  id: string;
  source: "banner" | "promo";
  kind: "oferta" | "descuento" | "noticia" | "anuncio";
  title: string;
  body: string;
  image_path: string;
  pro_id: string | null;
  pro_name: string | null;
  url: string;
  distance_km: number | null;
};

/** Fila completa de pros (solo la ve su dueño). */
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
  min_notice_min: number;
  max_days_ahead: number;
  slot_step_min: number;
  plan: string;
  plan_until: string | null;
  verified: boolean;
  active: boolean;
  suspended: boolean;
  rating_avg: number;
  rating_count: number;
  created_at: string;
};

/** Vista pública pro_cards. */
export type ProCard = Pick<
  Pro,
  | "id" | "kind" | "name" | "headline" | "about" | "avatar_path" | "cover_path" | "phone" | "whatsapp" | "public_email"
  | "website" | "instagram" | "facebook" | "years_experience" | "address" | "city" | "lat" | "lng" | "show_exact_location"
  | "timezone" | "modes" | "home_radius_km" | "auto_accept" | "verified" | "rating_avg" | "rating_count" | "created_at"
> & { featured: boolean; has_license: boolean; category_ids: string[]; /** false = sin plan ni prueba vigente: no recibe citas nuevas. */ listed: boolean };

/** Fila de nearby_promos: promoción de un profesional cercano. */
export type NearbyPromo = {
  id: string;
  pro_id: string;
  pro_name: string;
  avatar_path: string | null;
  title: string;
  body: string;
  image_path: string;
  distance_km: number;
};

/** Fila de search_pros. */
export type SearchResult = {
  id: string;
  kind: "persona" | "negocio";
  name: string;
  headline: string;
  avatar_path: string | null;
  cover_path: string | null;
  city: string;
  lat: number;
  lng: number;
  distance_km: number | null;
  rating_avg: number;
  rating_count: number;
  verified: boolean;
  featured: boolean;
  modes: Mode[];
  min_price: number | null;
  categories: string[];
  open_now: boolean;
};

export type Service = {
  id: string;
  pro_id: string;
  category_id: string | null;
  name: string;
  description: string;
  price_type: PriceType;
  price: number | null;
  duration_min: number;
  modes: Mode[];
  active: boolean;
  sort: number;
};

export type ProHour = { id: string; pro_id: string; weekday: number; starts: string; ends: string };
export type TimeOff = { id: string; pro_id: string; starts_at: string; ends_at: string; reason: string };
export type ProPhoto = { id: string; pro_id: string; path: string; caption: string; sort: number; created_at: string };

export type Appointment = {
  id: string;
  pro_id: string;
  client_id: string | null;
  client_name: string;
  client_phone: string;
  service_id: string | null;
  service_name: string;
  price_type: PriceType;
  price: number | null;
  final_price: number | null;
  starts_at: string;
  ends_at: string;
  mode: Mode;
  address: string;
  lat: number | null;
  lng: number | null;
  status: AppointmentStatus;
  respond_by: string | null;
  responded_at: string | null;
  notes: string;
  pro_message: string;
  client_attended_at: string | null;
  cancelled_by: string | null;
  cancel_reason: string;
  completed_at: string | null;
  created_by: string | null;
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

export type ReviewCard = {
  id: string;
  pro_id: string;
  rating: number;
  comment: string;
  reply: string;
  replied_at: string | null;
  created_at: string;
  client_name: string;
  client_avatar: string | null;
  service_name: string | null;
};

export type Notification = {
  id: string;
  user_id: string;
  title: string;
  body: string;
  data: { url?: string; [key: string]: unknown };
  read_at: string | null;
  created_at: string;
};

export type ProStats = {
  from: string;
  to: string;
  by_status: Partial<Record<AppointmentStatus, number>>;
  earned: number;
  pending_now: number;
  upcoming: number;
  new_clients: number;
  rating_avg: number;
  rating_count: number;
  favorites: number;
  by_day: { day: string; appointments: number; earned: number }[];
  top_services: { name: string; times: number }[];
};
