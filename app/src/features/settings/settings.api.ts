import { getSupabaseClient } from "../../lib/supabase";

export async function rpc<T>(name: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await getSupabaseClient().rpc(name, args);
  if (error) throw new Error(error.message);
  return data as T;
}

export const errorText = (error: unknown) =>
  error instanceof Error ? error.message : "Something went wrong. Please try again.";
