import * as ImagePicker from "expo-image-picker";
import * as WebBrowser from "expo-web-browser";
import { useRouter } from "expo-router";
import { useEffect, useState, type ReactNode } from "react";
import { Alert, Pressable, Switch, Text, View } from "react-native";

import { t } from "./i18n";
import { LanguageCard, LanguageSwitch } from "./language";
import { dateShort, time } from "./format";
import { appFor } from "./location";
import { unregisterPush } from "./push";
import { useSession } from "./session";
import { api, appKind, authErrorMessage, dbError, supabase, siteUrl, supabaseConfigured, uploadMedia, webUrl } from "./supabase";
import type { Notification, Profile } from "./types";
import { Avatar, Button, C, Card, Empty, ErrorText, Field, H1, H2, Loading, Muted, Row, Screen } from "./ui";

/** Entrar. `intro` dice para qué es esta app. Al entrar regresa, o va a "/". */
export function SignInScreen({ intro }: { intro: string }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");

  return (
    <Screen>
      <LanguageSwitch />
      <H1>{t("Bienvenido a Akos")}</H1>
      <Muted>{intro}</Muted>
      {!supabaseConfigured() && <ErrorText>{t("Falta configurar Supabase en el archivo .env.")}</ErrorText>}
      <Card>
        <Field label={t("Correo")} autoCapitalize="none" keyboardType="email-address" autoComplete="email" value={email} onChangeText={setEmail} />
        <Field label={t("Contraseña")} secureTextEntry autoComplete="password" value={password} onChangeText={setPassword} />
        <ErrorText>{error}</ErrorText>
        {info ? <Text style={{ color: C.money }}>{info}</Text> : null}
        <Button
          title={t("Entrar")}
          onPress={async () => {
            setError("");
            const { error } = await supabase().auth.signInWithPassword({ email: email.trim(), password });
            if (error) return setError(authErrorMessage(error));
            if (router.canGoBack()) router.back();
            else router.replace("/");
          }}
        />
        <Button
          title={t("Olvidé mi contraseña")}
          variant="outline"
          small
          onPress={async () => {
            if (!email.trim()) return setError(t("Escribe tu correo primero."));
            const { error } = await supabase().auth.resetPasswordForEmail(email.trim(), { redirectTo: `${siteUrl()}/nueva-contrasena` });
            if (error) setError(authErrorMessage(error));
            else setInfo(t("Te enviamos un enlace para cambiar tu contraseña."));
          }}
        />
      </Card>
      <Pressable onPress={() => router.replace("/registro")}>
        <Text style={{ textAlign: "center", color: C.brand, fontWeight: "600", padding: 8 }}>{t("¿No tienes cuenta? Crear cuenta")}</Text>
      </Pressable>
    </Screen>
  );
}

/** Crear cuenta. Una sola cuenta para las dos apps (usuario y profesional). */
export function SignUpScreen({ intro }: { intro: string }) {
  const router = useRouter();
  const [form, setForm] = useState({ full_name: "", phone: "", email: "", password: "" });
  const [terms, setTerms] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);

  if (sent)
    return (
      <Screen>
        <Card>
          <H1>{t("Revisa tu correo")}</H1>
          <Muted>{t("Te enviamos un enlace a {correo} para confirmar tu cuenta. Después vuelve y entra.", { correo: form.email })}</Muted>
          <Button title={t("Ir a entrar")} onPress={() => router.replace("/entrar")} />
        </Card>
      </Screen>
    );

  return (
    <Screen>
      <LanguageSwitch />
      <H1>{t("Crear cuenta")}</H1>
      <Muted>{intro}</Muted>
      <Card>
        <Field label={t("Nombre")} autoComplete="name" value={form.full_name} onChangeText={(full_name) => setForm({ ...form, full_name })} />
        <Field label={t("Teléfono")} keyboardType="phone-pad" value={form.phone} onChangeText={(phone) => setForm({ ...form, phone })} />
        <Field label={t("Correo")} autoCapitalize="none" keyboardType="email-address" value={form.email} onChangeText={(email) => setForm({ ...form, email })} />
        <Field label={t("Contraseña")} secureTextEntry value={form.password} onChangeText={(password) => setForm({ ...form, password })} />
        <Row>
          <Switch value={terms} onValueChange={setTerms} trackColor={{ true: C.brand }} />
          <Text style={{ flex: 1, color: C.muted, fontSize: 13 }}>
            {t("Acepto los")}{" "}
            <Text style={{ color: C.brand }} onPress={() => void WebBrowser.openBrowserAsync(`${webUrl()}/terminos`)}>
              {t("términos")}
            </Text>{" "}
            {t("y el")}{" "}
            <Text style={{ color: C.brand }} onPress={() => void WebBrowser.openBrowserAsync(`${webUrl()}/privacidad`)}>
              {t("aviso de privacidad")}
            </Text>
            .
          </Text>
        </Row>
        <ErrorText>{error}</ErrorText>
        <Button
          title={t("Crear cuenta")}
          onPress={async () => {
            setError("");
            if (!terms) return setError(t("Acepta los términos para continuar."));
            if (form.password.length < 8) return setError(t("La contraseña debe tener al menos 8 caracteres."));
            const { data, error } = await supabase().auth.signUp({
              email: form.email.trim(),
              password: form.password,
              options: { data: { full_name: form.full_name.trim(), phone: form.phone.trim(), terms: true } },
            });
            if (error) return setError(authErrorMessage(error));
            if (data.session) router.replace("/");
            else setSent(true);
          }}
        />
      </Card>
      <Pressable onPress={() => router.replace("/entrar")}>
        <Text style={{ textAlign: "center", color: C.brand, fontWeight: "600", padding: 8 }}>{t("¿Ya tienes cuenta? Entrar")}</Text>
      </Pressable>
    </Screen>
  );
}

/** Avisos de esta app (los de /profesional en Akos Pro, los demás en Akos). */
export function NotificationsScreen({ onOpen }: { onOpen?: (url: string) => void }) {
  const { session } = useSession();
  const [rows, setRows] = useState<Notification[] | null>(null);

  useEffect(() => {
    if (!session) return;
    const db = supabase();
    db.from("notifications")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(150)
      .then(({ data }) => {
        const mine = ((data ?? []) as Notification[]).filter((row) => appFor(row.data) === appKind());
        setRows(mine);
        const unread = mine.filter((row) => !row.read_at).map((row) => row.id);
        if (unread.length) void db.from("notifications").update({ read_at: new Date().toISOString() }).in("id", unread);
      });
  }, [session]);

  if (!rows) return <Loading />;
  return (
    <Screen>
      {rows.length === 0 && <Empty title={t("No tienes notificaciones")} />}
      {rows.map((row) => (
        <Pressable key={row.id} disabled={!onOpen || !row.data.url} onPress={() => row.data.url && onOpen?.(row.data.url)}>
          <Card style={row.read_at ? undefined : { borderColor: C.brand }}>
            <Text style={{ fontWeight: "700", color: C.text }}>{row.title}</Text>
            <Muted>{row.body}</Muted>
            <Muted>
              {dateShort(row.created_at)} {time(row.created_at)}
            </Muted>
          </Card>
        </Pressable>
      ))}
    </Screen>
  );
}

/**
 * Cuenta: foto, nombre, teléfono, notificaciones, salir y borrar cuenta.
 * `children` va entre el formulario y los botones de la cuenta (cada app pone sus enlaces).
 */
export function ProfileScreen({ signedOut, children }: { signedOut: string; children?: ReactNode }) {
  const { session, profile, loading } = useSession();
  const router = useRouter();
  if (loading) return <Loading />;
  if (!session || !profile)
    return (
      <Screen>
        <Card>
          <H2>{t("Tu cuenta")}</H2>
          <Muted>{signedOut}</Muted>
          <Button title={t("Entrar")} onPress={() => router.push("/entrar")} />
          <Button title={t("Crear cuenta")} variant="outline" onPress={() => router.push("/registro")} />
        </Card>
        {children}
        <LanguageCard />
      </Screen>
    );
  return (
    <ProfileForm key={profile.id} profile={profile}>
      {children}
    </ProfileForm>
  );
}

function ProfileForm({ profile, children }: { profile: Profile; children?: ReactNode }) {
  const { reload } = useSession();
  const router = useRouter();
  const [form, setForm] = useState({ full_name: profile.full_name, phone: profile.phone });
  const [error, setError] = useState("");

  const save = async (values: Partial<Profile>) => {
    setError("");
    const { error } = await supabase().from("profiles").update(values).eq("id", profile.id);
    if (error) {
      setError(dbError(error));
      return false;
    }
    await reload();
    return true;
  };

  return (
    <Screen>
      <Card>
        <Row>
          <Pressable
            accessibilityLabel={t("Cambiar foto")}
            onPress={async () => {
              const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.7, allowsEditing: true, aspect: [1, 1] });
              if (picked.canceled) return;
              const asset = picked.assets[0];
              const { path, error } = await uploadMedia(profile.id, asset.uri, asset.mimeType ?? "image/jpeg");
              if (error) return setError(dbError(error));
              await save({ avatar_path: path });
            }}
          >
            <Avatar path={profile.avatar_path} name={profile.full_name} size={64} />
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text style={{ fontWeight: "700", color: C.text }}>{profile.full_name || t("Sin nombre")}</Text>
            <Muted>{profile.email}</Muted>
          </View>
        </Row>
        <Field label={t("Nombre")} value={form.full_name} onChangeText={(full_name) => setForm({ ...form, full_name })} />
        <Field label={t("Teléfono")} keyboardType="phone-pad" value={form.phone} onChangeText={(phone) => setForm({ ...form, phone })} />
        <ErrorText>{error}</ErrorText>
        <Button
          title={t("Guardar")}
          onPress={async () => {
            if (await save({ full_name: form.full_name.trim(), phone: form.phone.trim() })) Alert.alert(t("Listo"), t("Datos guardados."));
          }}
        />
      </Card>
      <Button title={t("Notificaciones")} variant="outline" icon="notifications-outline" onPress={() => router.push("/notificaciones")} />
      {children}
      <LanguageCard />
      <Row style={{ justifyContent: "center", gap: 16 }}>
        <Text style={{ color: C.muted }} onPress={() => void WebBrowser.openBrowserAsync(`${webUrl()}/terminos`)}>
          {t("Términos")}
        </Text>
        <Text style={{ color: C.muted }} onPress={() => void WebBrowser.openBrowserAsync(`${webUrl()}/privacidad`)}>
          {t("Privacidad")}
        </Text>
      </Row>
      <Button
        title={t("Salir")}
        variant="outline"
        icon="log-out-outline"
        onPress={async () => {
          await unregisterPush();
          await supabase().auth.signOut();
          router.replace("/");
        }}
      />
      <Button
        title={t("Borrar mi cuenta")}
        variant="danger"
        onPress={() =>
          Alert.alert(t("Borrar cuenta"), t("Se borran tu perfil, tus citas y, si eres profesional, tu perfil profesional. No se puede deshacer."), [
            { text: t("Cancelar") },
            {
              text: t("Borrar"),
              style: "destructive",
              onPress: async () => {
                try {
                  await api("/api/cuenta", {}, "DELETE");
                  await supabase().auth.signOut();
                  router.replace("/");
                } catch (caught) {
                  Alert.alert(t("No se pudo borrar"), caught instanceof Error ? caught.message : String(caught));
                }
              },
            },
          ])
        }
      />
    </Screen>
  );
}
