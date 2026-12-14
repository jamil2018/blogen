"use server";

import { authOrigin } from "../lib/auth-redirect";
import { createAdminClient } from "../lib/supabase/admin";
import { revalidatePath } from "next/cache";
import { createClient } from "../lib/supabase/server";
import { getCurrentUser } from "../lib/db/auth";
import { mapUser, PROFILE_COLUMNS, type ProfileRow } from "../lib/db/mappers";
import type { User } from "../types/user";

function authError(message: string, status = 400) {
  const error = new Error(message) as Error & { status?: number };
  error.status = status;
  return error;
}

export type SignUpInput = {
  name: string;
  email: string;
  password: string;
};

export type SignUpResult =
  | { status: "authenticated"; user: User }
  | { status: "confirm_email"; email: string };

export async function signUp(input: SignUpInput): Promise<SignUpResult> {
  const supabase = await createClient();
  const origin = authOrigin(process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000");
  const { data, error } = await supabase.auth.signUp({
    email: input.email,
    password: input.password,
    options: {
      emailRedirectTo: new URL("/auth/callback", origin).href,
      data: { name: input.name },
    },
  });

  if (error) throw authError(error.message, 400);
  if (!data.user) throw authError("Registration failed", 400);

  if (!data.session) {
    return { status: "confirm_email", email: input.email };
  }

  const user = await getCurrentUser();
  if (!user) throw authError("Registration failed", 400);
  revalidatePath("/", "layout");
  return { status: "authenticated", user };
}

export type SignInInput = { identifier: string; password: string };

async function loginEmail(identifier: string) {
  if (identifier.includes("@")) return identifier;

  // Profile names can be shared and profile email is independently editable.
  // Only resolve an unambiguous name to its verified Auth identity.
  const admin = createAdminClient();
  const { data: matches, error } = await admin
    .from("profiles")
    .select("id")
    .eq("name", identifier)
    .limit(2);
  if (error) throw error;
  if (matches.length !== 1) return null;

  const { data, error: lookupError } = await admin.auth.admin.getUserById(matches[0].id);
  if (lookupError) throw lookupError;
  return data.user.email;
}

export async function signIn({ identifier, password }: SignInInput) {
  const invalid = { error: "Invalid email, username or password. If your name is shared, use your email." };
  if (typeof identifier !== "string" || !identifier.trim() ||
      typeof password !== "string" || !password) return invalid;

  const email = await loginEmail(identifier.trim());
  if (!email) return invalid;
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    if (error.code === "email_not_confirmed") {
      return { error: "Confirm your email before signing in." };
    }
    if (error.status === 429) return { error: "Too many attempts. Try again later." };
    if (!error.status || error.status >= 500) return { error: "Sign-in unavailable. Try again later." };
    return invalid;
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("is_admin")
    .eq("id", data.user.id)
    .maybeSingle();
  revalidatePath("/", "layout");
  return { isAdmin: profile?.is_admin ?? false };
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  revalidatePath("/", "layout");
}

export async function getSessionUser(): Promise<User | null> {
  return getCurrentUser();
}

export async function fetchProfile(userId: string): Promise<User> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("profiles")
    .select(PROFILE_COLUMNS)
    .eq("id", userId)
    .maybeSingle();
  if (error || !data) throw new Error("User not found");
  return mapUser(data as ProfileRow);
}
