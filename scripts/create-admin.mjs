#!/usr/bin/env node
/**
 * Creates (or promotes) a store admin.
 *
 *   node --env-file=.env.local scripts/create-admin.mjs you@studio.com 'a-long-password'
 *
 * Uses the service-role key, so it must only ever be run locally.
 */
import { createClient } from "@supabase/supabase-js";

const [email, password] = process.argv.slice(2);

if (!email) {
  console.error("Usage: node --env-file=.env.local scripts/create-admin.mjs <email> [password]");
  process.exit(1);
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !serviceKey) {
  console.error("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set.");
  process.exit(1);
}

const supabase = createClient(url, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

async function findUserByEmail(target) {
  // listUsers is paginated; a store has a handful of admins at most.
  for (let page = 1; page <= 10; page += 1) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw new Error(error.message);
    const match = data.users.find((user) => user.email?.toLowerCase() === target.toLowerCase());
    if (match) return match;
    if (data.users.length < 200) return null;
  }
  return null;
}

const normalizedEmail = email.trim().toLowerCase();
let user = await findUserByEmail(normalizedEmail);

if (user) {
  console.log(`User already exists (${user.id}).`);
  if (password) {
    const { error } = await supabase.auth.admin.updateUserById(user.id, { password });
    if (error) throw new Error(`Could not update password: ${error.message}`);
    console.log("Password updated.");
  }
} else {
  if (!password) {
    console.error("A password is required when creating a new user.");
    process.exit(1);
  }
  const { data, error } = await supabase.auth.admin.createUser({
    email: normalizedEmail,
    password,
    email_confirm: true,
  });
  if (error) throw new Error(`Could not create user: ${error.message}`);
  user = data.user;
  console.log(`Created user ${user.id}.`);
}

const { error: grantError } = await supabase
  .from("admins")
  .upsert({ user_id: user.id, email: normalizedEmail }, { onConflict: "user_id" });

if (grantError) throw new Error(`Could not grant admin access: ${grantError.message}`);

console.log(`${normalizedEmail} can now sign in at /admin/login`);
