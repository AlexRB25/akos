// Datos FICTICIOS para las capturas de las tiendas (ninguna persona ni negocio real). Categorías: las reales de Akos.
export const HOY = new Date(2026, 11, 29, 10, 0);
const iso = (dias, hh = 10, mm = 0) => { const d = new Date(HOY); d.setDate(d.getDate() + dias); d.setHours(hh, mm, 0, 0); return d.toISOString(); };
export const USER = "00000000-0000-4000-8000-000000000001";
export const OWNER = "00000000-0000-4000-8000-000000000002";

// [id, nombre, frase, categoría (slug), ciudad, lat, lng, rating, reseñas, color, emoji, tipo, verificado, destacado, precio desde]
const P = [
  ["p1", "Dra. Mariana López", "Dentista · limpieza, resinas y ortodoncia", "salud", "Guadalajara", 20.6767, -103.3475, 4.9, 128, "#0E9F6E", "🦷", "persona", true, true, 450],
  ["p2", "Plomería Hernández", "Fugas, boilers y tinacos en el día", "plomeros", "Guadalajara", 20.6702, -103.3601, 4.8, 86, "#1C64F2", "🔧", "negocio", true, false, 350],
  ["p3", "Pastelería Dulce Hogar", "Pasteles personalizados y mesas de postres", "panaderias", "Guadalajara", 20.6841, -103.3389, 4.9, 203, "#E74694", "🎂", "negocio", true, true, 280],
  ["p4", "Lic. Andrea Castillo", "Abogada familiar y laboral", "abogados", "Guadalajara", 20.6655, -103.3502, 4.7, 54, "#7E3AF2", "⚖️", "persona", true, false, 600],
  ["p5", "Electricista Jorge Ramírez", "Instalaciones, cortos y centros de carga", "electricistas", "Guadalajara", 20.6893, -103.3551, 4.8, 97, "#FF8A4C", "⚡", "persona", false, false, 300],
  ["p6", "Estética Brillo", "Corte, color, uñas y maquillaje", "belleza", "Guadalajara", 20.6721, -103.3299, 4.8, 156, "#D61F69", "💇", "negocio", true, false, 180],
  ["p7", "Taller Mecánico Vargas", "Afinación, frenos y diagnóstico", "autos", "Guadalajara", 20.6612, -103.3420, 4.6, 71, "#4B5563", "🚗", "negocio", false, false, 400],
  ["p8", "TecnoFix Reparaciones", "Pantallas, baterías y computadoras", "tecnologia", "Guadalajara", 20.6798, -103.3651, 4.7, 112, "#0694A2", "📱", "negocio", true, false, 250],
];
export const ME = { lat: 20.6736, lng: -103.3440 };
const dist = (lat, lng) => {
  const r = (x) => (x * Math.PI) / 180, h = Math.sin(r(lat - ME.lat) / 2) ** 2 + Math.cos(r(ME.lat)) * Math.cos(r(lat)) * Math.sin(r(lng - ME.lng) / 2) ** 2;
  return +(12742 * Math.asin(Math.sqrt(h))).toFixed(1);
};
export const COLORS = Object.fromEntries(P.map((p) => [p[0], [p[9], p[10]]]));

export function build(categories) {
  const cat = (slug) => categories.find((c) => c.slug === slug)?.id ?? null;
  const pros = P.map(([id, name, headline, slug, , lat, lng, rating_avg, rating_count, , , kind, verified, featured]) => ({
    id, owner_id: id === "p1" ? OWNER : "o-" + id, kind, name, headline,
    about: {
      p1: "Odontóloga general con 12 años de experiencia. Consultorio con equipo digital y atención sin dolor para niños y adultos. Aceptamos tarjeta y transferencia.",
      p3: "Hacemos pasteles para cumpleaños, bodas y XV años con el diseño que imagines. Pedidos con 3 días de anticipación; entregamos en toda la zona metropolitana.",
    }[id] ?? "Atención puntual y garantía en cada trabajo. Agenda tu cita desde Akos y te confirmamos en minutos.",
    avatar_path: `demo/${id}-avatar.svg`, cover_path: `demo/${id}-cover.svg`, phone: "33 0000 0000", whatsapp: "", public_email: "", website: "", instagram: "", facebook: "",
    license: verified ? "12345678" : "", years_experience: 8, address: "Av. Chapultepec 123, Americana", city: "Guadalajara", lat, lng, show_exact_location: true,
    timezone: "America/Mexico_City", modes: id === "p2" || id === "p5" ? ["domicilio"] : ["local", "domicilio"], home_radius_km: 15, travel_min: 30, auto_accept: false,
    min_notice_min: 60, max_days_ahead: 30, slot_step_min: 30, plan: id === "p1" ? "pro" : "free", plan_until: id === "p1" ? iso(24) : null, verified,
    trial_until: null, credits: 3, ref_code: "MARIANA", active: true, suspended: false, rating_avg, rating_count, created_at: iso(-300),
    featured, has_license: verified, category_ids: [cat(slug)].filter(Boolean), listed: true, no_specialty: true,
  }));
  const search = P.map((p, i) => ({
    id: p[0], kind: p[11], name: p[1], headline: p[2], avatar_path: `demo/${p[0]}-avatar.svg`, cover_path: `demo/${p[0]}-cover.svg`, city: "Guadalajara",
    lat: p[5], lng: p[6], distance_km: dist(p[5], p[6]), rating_avg: p[7], rating_count: p[8], verified: p[12], featured: p[13],
    modes: pros[i].modes, min_price: p[14], categories: [categories.find((c) => c.slug === p[3])?.name].filter(Boolean), open_now: i !== 6,
  })).sort((a, b) => Number(b.featured) - Number(a.featured) || a.distance_km - b.distance_km);
  const S = (id, pro_id, name, description, price_type, price, duration_min) => ({ id, pro_id, category_id: null, name, description, price_type, price, duration_min, modes: ["local"], active: true, sort: 0 });
  const services = [
    S("s1", "p1", "Limpieza dental", "Limpieza con ultrasonido y pulido. Incluye revisión.", "fijo", 450, 45),
    S("s2", "p1", "Resina estética", "Restauración del color de tu diente.", "desde", 700, 60),
    S("s3", "p1", "Valoración de ortodoncia", "Revisión, fotos y plan de tratamiento.", "fijo", 300, 30),
    S("s4", "p1", "Blanqueamiento", "Sesión en consultorio con luz LED.", "fijo", 2500, 90),
    S("s5", "p3", "Pastel personalizado", "Desde 20 porciones, con el diseño que quieras.", "desde", 650, 30),
    S("s6", "p3", "Mesa de postres", "Para 50 personas, con montaje.", "cotizar", null, 60),
  ];
  const hours = [1, 2, 3, 4, 5].flatMap((w) => [{ id: "h" + w, pro_id: "p1", weekday: w, starts: "09:00", ends: "14:00" }, { id: "hh" + w, pro_id: "p1", weekday: w, starts: "16:00", ends: "20:00" }]).concat([{ id: "h6", pro_id: "p1", weekday: 6, starts: "09:00", ends: "13:00" }]);
  const R = (id, pro_id, rating, comment, client_name, d, service_name, reply = "") => ({ id, pro_id, rating, comment, reply, replied_at: reply ? iso(d + 1) : null, created_at: iso(d), client_name, client_avatar: null, service_name });
  const reviews = [
    R("r1", "p1", 5, "Excelente atención, muy paciente con mi hijo. El consultorio súper limpio y puntual.", "Laura", -2, "Limpieza dental", "¡Gracias, Laura! Fue un gusto atenderlos."),
    R("r2", "p1", 5, "Me explicó todo el tratamiento y el precio desde el inicio. Muy recomendable.", "Carlos", -6, "Valoración de ortodoncia"),
    R("r3", "p1", 4, "Muy buena atención, solo esperé unos minutos.", "Sofía", -11, "Resina estética", "Gracias por tu paciencia, Sofía."),
    R("r4", "p1", 5, "Agendé desde la app en un minuto y me confirmaron al momento.", "Miguel", -15, "Limpieza dental"),
  ];
  const A = (id, client_name, service_name, price, d, hh, mm, status, mode = "local", notes = "") => ({
    id, pro_id: "p1", client_id: id === "a1" || id === "u1" || id === "u2" ? USER : null, client_name, client_phone: "33 0000 0000", service_id: null, service_name,
    price_type: "fijo", price, final_price: status === "completada" ? price : null, starts_at: iso(d, hh, mm), ends_at: iso(d, hh + 1, mm), mode, address: mode === "domicilio" ? "Calle Morelos 456, Centro" : "",
    lat: null, lng: null, status, respond_by: status === "pendiente" ? iso(d, hh - 2) : null, responded_at: null, notes, pro_message: "", client_attended_at: null,
    cancelled_by: null, cancel_reason: "", completed_at: null, created_by: null, created_at: iso(-1),
  });
  const appointments = [
    A("a1", "Laura Méndez", "Limpieza dental", 450, 0, 11, 0, "aceptada"),
    A("a2", "Carlos Ruiz", "Valoración de ortodoncia", 300, 0, 12, 30, "pendiente", "local", "Es para mi hija de 12 años."),
    A("a3", "Sofía Torres", "Resina estética", 700, 0, 16, 0, "aceptada"),
    A("a4", "Miguel Ángel Pérez", "Blanqueamiento", 2500, 0, 18, 0, "aceptada"),
    A("a5", "Fernanda Gómez", "Limpieza dental", 450, 1, 9, 30, "pendiente"),
    A("a6", "Ricardo Salas", "Resina estética", 700, 1, 17, 0, "aceptada"),
  ];
  const myAppointments = [
    { ...A("u1", "Alex", "Limpieza dental", 450, 1, 11, 0, "aceptada"), pro_id: "p1" },
    { ...A("u2", "Alex", "Pastel personalizado", 650, 4, 13, 0, "pendiente", "domicilio"), pro_id: "p3", service_name: "Pastel personalizado" },
  ];
  const photos = [1, 2, 3, 4].map((n) => ({ id: "f" + n, pro_id: "p1", path: `demo/foto${n}.svg`, caption: "", sort: n, created_at: iso(-n) }));
  const carousel = [
    { id: "b1", source: "promo", kind: "descuento", title: "20 % en tu limpieza dental", body: "Solo esta semana con la Dra. Mariana López", image_path: "demo/promo1.svg", pro_id: "p1", pro_name: "Dra. Mariana López", url: "", distance_km: 0.4 },
    { id: "b2", source: "promo", kind: "oferta", title: "Pastel de 20 porciones a $590", body: "Pastelería Dulce Hogar", image_path: "demo/promo2.svg", pro_id: "p3", pro_name: "Pastelería Dulce Hogar", url: "", distance_km: 1.3 },
  ];
  const promos = carousel.map((c) => ({ id: c.id, pro_id: c.pro_id, pro_name: c.pro_name, avatar_path: `demo/${c.pro_id}-avatar.svg`, title: c.title, body: c.body, image_path: c.image_path, distance_km: c.distance_km }));
  const days = [...Array(30)].map((_, i) => { const d = new Date(HOY); d.setDate(d.getDate() - 29 + i); return { day: d.toISOString().slice(0, 10), appointments: [2, 3, 4, 2, 5, 3, 1][i % 7], earned: [900, 1450, 2100, 750, 3200, 1600, 450][i % 7] }; });
  const stats = {
    from: days[0].day, to: days[29].day, by_status: { completada: 74, aceptada: 9, pendiente: 3, cancelada: 4, no_asistio: 2 }, earned: 48650, pending_now: 3, upcoming: 12,
    new_clients: 31, rating_avg: 4.9, rating_count: 128, favorites: 214, by_day: days,
    top_services: [{ name: "Limpieza dental", times: 38 }, { name: "Resina estética", times: 17 }, { name: "Valoración de ortodoncia", times: 12 }, { name: "Blanqueamiento", times: 7 }],
  };
  const profile = { id: USER, full_name: "Alex", email: "demo@example.com", phone: "", avatar_path: null, is_admin: false, blocked: false, created_at: iso(-90) };
  const ownerProfile = { ...profile, id: OWNER, full_name: "Mariana López" };
  const plans = [
    { id: "free", name: "Gratis", price_mxn: 0, billing_interval: "month", search_boost: 0, features: [], active: true, sort: 0, benefits: { fotos: 3, servicios: 5 }, description: "Para empezar" },
    { id: "pro", name: "Pro", price_mxn: 299, billing_interval: "month", search_boost: 1, features: ["Sales primero en tu zona"], active: true, sort: 1, benefits: { fotos: 30, servicios: true, promociones: true }, description: "Para crecer tu agenda" },
  ];
  const features = [
    { key: "servicios", name: "Servicios", kind: "cantidad", unit: "servicios", description: "", system: true, sort: 0, active: true },
    { key: "fotos", name: "Fotos de trabajos", kind: "cantidad", unit: "fotos", description: "", system: true, sort: 1, active: true },
    { key: "promociones", name: "Promociones en el inicio", kind: "si_no", unit: "", description: "", system: false, sort: 2, active: true },
  ];
  return { pros, search, services, hours, reviews, appointments, myAppointments, photos, carousel, promos, stats, profile, ownerProfile, plans, features };
}
