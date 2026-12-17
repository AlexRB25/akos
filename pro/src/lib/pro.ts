"use client";

import { dbError, supabase } from "./supabase";

/** Deja en pro_categories exactamente estas categorías. */
export async function saveCategories(proId: string, ids: string[]) {
  const db = supabase();
  const { data } = await db.from("pro_categories").select("category_id").eq("pro_id", proId);
  const current = (data ?? []).map((row) => row.category_id as string);
  const remove = current.filter((id) => !ids.includes(id));
  const add = ids.filter((id) => !current.includes(id));
  if (remove.length) {
    const { error } = await db.from("pro_categories").delete().eq("pro_id", proId).in("category_id", remove);
    if (error) throw new Error(dbError(error));
  }
  if (add.length) {
    const { error } = await db.from("pro_categories").insert(add.map((category_id) => ({ pro_id: proId, category_id })));
    if (error) throw new Error(dbError(error));
  }
}

/** Llama una RPC y convierte su error en uno legible. */
export async function rpc<T = unknown>(fn: string, args: Record<string, unknown>) {
  const { data, error } = await supabase().rpc(fn, args);
  if (error) throw new Error(dbError(error));
  return data as T;
}
