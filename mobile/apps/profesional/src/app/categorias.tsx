import { Button, dbError, ErrorText, Loading, Muted, Screen, supabase, useSession } from "@akos/shared";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";

import { CategoryPicker } from "@/components/CategoryPicker";

/** Categorías y subcategorías donde aparece el profesional. */
export default function Categories() {
  const { pro } = useSession();
  const router = useRouter();
  const [value, setValue] = useState<string[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!pro) return;
    supabase()
      .from("pro_categories")
      .select("category_id")
      .eq("pro_id", pro.id)
      .then(({ data }) => setValue((data ?? []).map((row: { category_id: string }) => row.category_id)));
  }, [pro]);

  if (!pro || !value) return <Loading />;
  return (
    <Screen>
      <Muted>Elige dónde te encuentran. Una subcategoría (por ejemplo Abogados → Penal) te pone también en su categoría.</Muted>
      <CategoryPicker value={value} onChange={setValue} />
      <ErrorText>{error}</ErrorText>
      <Button
        title="Guardar"
        onPress={async () => {
          setError("");
          if (value.length === 0) return setError("Elige al menos una categoría.");
          const db = supabase().from("pro_categories");
          const removed = await db.delete().eq("pro_id", pro.id).not("category_id", "in", `(${value.join(",")})`);
          if (removed.error) return setError(dbError(removed.error));
          const added = await supabase()
            .from("pro_categories")
            .upsert(value.map((category_id) => ({ pro_id: pro.id, category_id })), { ignoreDuplicates: true });
          if (added.error) return setError(dbError(added.error));
          router.back();
        }}
      />
    </Screen>
  );
}
