import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import Google from "next-auth/providers/google";
import { redirect } from "next/navigation";
import type { Actor, UserRole } from "@/lib/authz";
import { queryOne } from "@/lib/db";
import { ASHOKA_EMAIL_DOMAIN, displayNameFromEmail, isAshokaEmail } from "@/lib/email";

interface DbUser {
  id: number;
  email: string;
  full_name: string;
  role: UserRole;
  status: string;
  avatar_url: string | null;
}

export const googleConfigured = Boolean(
  process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET,
);
export const demoEnabled = process.env.DEMO_AUTH === "true";

/**
 * Google sign-in is restricted to the institutional domain. Set
 * ALLOWED_EMAIL_DOMAIN to override this for a deployment on another domain.
 */
function isAllowedEmail(email: string): boolean {
  const normalized = email.trim().toLowerCase();
  const domain = process.env.ALLOWED_EMAIL_DOMAIN?.trim().toLowerCase() ?? ASHOKA_EMAIL_DOMAIN;
  return normalized.endsWith(`@${domain}`);
}

async function ensureUser(email: string, name: string, image?: string | null): Promise<DbUser | null> {
  const normalized = email.trim().toLowerCase();
  if (!normalized) return null;

  const existing = await queryOne<DbUser>(
    `SELECT id, email, full_name, role, status, avatar_url FROM users WHERE email = $1`,
    [normalized],
  );

  if (existing) {
    if (existing.status !== "ACTIVE") return null;
    if (image && !existing.avatar_url) {
      await queryOne(
        `UPDATE users SET avatar_url = $2 WHERE id = $1 RETURNING id`,
        [existing.id, image],
      );
    }
    return existing;
  }

  if (!isAllowedEmail(normalized)) return null;

  return queryOne<DbUser>(
    `INSERT INTO users (email, full_name, avatar_url)
     VALUES ($1, $2, $3)
     ON CONFLICT (email) DO UPDATE SET avatar_url = COALESCE(users.avatar_url, EXCLUDED.avatar_url)
     RETURNING id, email, full_name, role, status, avatar_url`,
    [normalized, name.trim() || displayNameFromEmail(normalized) || normalized.split("@")[0], image ?? null],
  );
}

async function findOrCreateDemoUser(email: string): Promise<DbUser | null> {
  const normalized = email.trim().toLowerCase();
  if (!isAshokaEmail(normalized)) return null;

  const existing = await queryOne<DbUser>(
    `SELECT id, email, full_name, role, status, avatar_url
       FROM users WHERE email = $1`,
    [normalized],
  );
  if (existing) return existing.status === "ACTIVE" ? existing : null;

  return queryOne<DbUser>(
    `INSERT INTO users (email, full_name)
     VALUES ($1, $2)
     ON CONFLICT (email) DO UPDATE SET full_name = users.full_name
     RETURNING id, email, full_name, role, status, avatar_url`,
    [normalized, displayNameFromEmail(normalized) || normalized.split("@")[0]],
  );
}

const providers = [];

if (googleConfigured) {
  providers.push(
    Google({
      clientId: process.env.AUTH_GOOGLE_ID!,
      clientSecret: process.env.AUTH_GOOGLE_SECRET!,
      authorization: {
        params: { prompt: "select_account", scope: "openid email profile" },
      },
    }),
  );
}

if (demoEnabled) {
  providers.push(
    Credentials({
      id: "demo",
      name: "Demo account",
      credentials: {
        email: { label: "Email", type: "email" },
      },
      async authorize(credentials) {
        if (process.env.DEMO_AUTH !== "true") return null;
        const email = String(credentials?.email ?? "").toLowerCase();
        if (!email) return null;
        const user = await findOrCreateDemoUser(email);
        if (!user || user.status !== "ACTIVE") return null;
        return {
          id: String(user.id),
          email: user.email,
          name: user.full_name,
          image: user.avatar_url,
          role: user.role,
        };
      },
    }),
  );
}

// Auth.js needs at least one provider to initialise. When neither Google nor
// demo auth is configured the app still boots and the login page explains how
// to configure it.
if (providers.length === 0) {
  providers.push(
    Credentials({
      id: "unconfigured",
      name: "Not configured",
      credentials: {},
      async authorize() {
        return null;
      },
    }),
  );
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  secret: process.env.AUTH_SECRET,
  trustHost: true,
  session: { strategy: "jwt", maxAge: 7 * 24 * 60 * 60 },
  pages: { signIn: "/login" },
  providers,
  callbacks: {
    async signIn({ user, account }) {
      if (!user.email) return false;

      if (account?.provider === "google" && !isAllowedEmail(user.email)) return false;

      const dbUser = await ensureUser(
        user.email,
        user.name ?? displayNameFromEmail(user.email),
        user.image,
      );
      if (!dbUser) return false;

      user.id = String(dbUser.id);
      user.role = dbUser.role;
      return true;
    },

    async jwt({ token, user }) {
      if (user) {
        token.uid = String(user.id);
        token.role = (user as { role?: UserRole }).role ?? "STUDENT";
      }
      return token;
    },

    async session({ session, token }) {
      if (session.user) {
        session.user.id = (token.uid as string | undefined) ?? "";
        session.user.role = (token.role as UserRole | undefined) ?? "STUDENT";
      }
      return session;
    },
  },
});

export async function getActor(): Promise<Actor | null> {
  const session = await auth();
  if (!session?.user?.id) return null;
  return {
    id: Number(session.user.id),
    role: session.user.role,
    name: session.user.name ?? "",
    email: session.user.email ?? "",
  };
}

export async function requireActor(next = "/catalogue"): Promise<Actor> {
  const actor = await getActor();
  if (!actor) redirect(`/login?next=${encodeURIComponent(next)}`);
  return actor;
}

export async function requireLibrarian(next = "/librarian"): Promise<Actor> {
  const actor = await requireActor(next);
  if (actor.role !== "LIBRARIAN") redirect("/catalogue?error=librarian-only");
  return actor;
}
