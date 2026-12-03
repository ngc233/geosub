import { canAdmin, type AdminCapability } from "./admin-permissions";
import {
  getAdminSessionCookieNames,
  getAdminTrustedDeviceCookieNames,
} from "./admin-proxy-policy";
import "server-only";

import { createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { cache as reactCache } from "react";
import { Prisma } from "@prisma/client";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { adminPrisma as prisma } from "./prisma";

const COOKIE_NAME = "geosub_admin_session";
const DEFAULT_SESSION_HOURS = 24;
const MAX_SESSION_HOURS = 24 * 7;
const MAX_ACTIVE_SESSIONS = 5;
const LOGIN_WINDOW_MINUTES = 15;
const LOGIN_BLOCK_MINUTES = 30;
const LOGIN_ATTEMPT_RETENTION_DAYS = 7;
// A browser that completed a successful login may still try its own account while
// that account is locked by failures from elsewhere. The per-IP limit always applies.
const TRUSTED_DEVICE_COOKIE_NAME = "geosub_admin_device";
const TRUSTED_DEVICE_DAYS = 30;
const MAX_TRUSTED_DEVICES = 10;
const TRUSTED_DEVICE_MAX_FAILURES = 5;

function readCookieByNames(
  cookieStore: { get(name: string): { value?: string } | undefined },
  names: readonly string[],
): string | undefined {
  for (const name of names) {
    const value = cookieStore.get(name)?.value;
    if (value) return value;
  }
  return undefined;
}

function readAllCookieTokensByNames(
  cookieStore: { get(name: string): { value?: string } | undefined },
  names: readonly string[],
): string[] {
  const seen = new Set<string>();
  for (const name of names) {
    const value = cookieStore.get(name)?.value;
    if (value) seen.add(value);
  }
  return [...seen];
}

type LoginThrottleKey = {
  keyHash: string;
  scope: "account" | "ip";
  limit: number;
};

type LoginThrottleRow = {
  blocked_until: Date | null;
};

function getSessionHours() {
  const configured = Number(process.env.GEOSUB_ADMIN_SESSION_HOURS);

  if (!Number.isFinite(configured)) {
    return DEFAULT_SESSION_HOURS;
  }

  return Math.min(Math.max(Math.trunc(configured), 1), MAX_SESSION_HOURS);
}

function hashLoginThrottleKey(scope: LoginThrottleKey["scope"], value: string) {
  return createHash("sha256")
    .update(`${scope}:${value.trim().toLowerCase()}`)
    .digest("hex");
}

function getLoginThrottleKeys(email: string, ipAddress: string): LoginThrottleKey[] {
  return [
    {
      keyHash: hashLoginThrottleKey("ip", ipAddress || "unknown"),
      scope: "ip",
      limit: 5,
    },
    {
      keyHash: hashLoginThrottleKey("account", email),
      scope: "account",
      limit: 8,
    },
  ];
}

export async function getAdminLoginThrottle(
  email: string,
  ipAddress: string,
  { trustedDevice = false }: { trustedDevice?: boolean } = {},
) {
  const keys = getLoginThrottleKeys(email, ipAddress).filter(
    (key) => !(trustedDevice && key.scope === "account"),
  );
  const rows = await prisma.$queryRaw<LoginThrottleRow[]>(Prisma.sql`
    SELECT blocked_until
    FROM admin_login_attempts
    WHERE key_hash IN (${Prisma.join(keys.map((key) => key.keyHash))})
      AND blocked_until > NOW()
    ORDER BY blocked_until DESC
    LIMIT 1
  `);
  const blockedUntil = rows[0]?.blocked_until || null;

  return {
    blocked: Boolean(blockedUntil),
    retryAfterSeconds: blockedUntil
      ? Math.max(1, Math.ceil((blockedUntil.getTime() - Date.now()) / 1000))
      : 0,
  };
}

export async function recordAdminLoginFailure(email: string, ipAddress: string) {
  const keys = getLoginThrottleKeys(email, ipAddress);

  await prisma.$transaction(
    keys.map((key) =>
      prisma.$executeRaw(Prisma.sql`
        INSERT INTO admin_login_attempts (
          key_hash,
          scope,
          attempt_count,
          window_started_at,
          blocked_until,
          updated_at
        )
        VALUES (${key.keyHash}, ${key.scope}, 1, NOW(), NULL, NOW())
        ON CONFLICT (key_hash) DO UPDATE
        SET
          scope = EXCLUDED.scope,
          attempt_count = CASE
            WHEN admin_login_attempts.window_started_at < NOW() - make_interval(mins => ${LOGIN_WINDOW_MINUTES})
              THEN 1
            ELSE admin_login_attempts.attempt_count + 1
          END,
          window_started_at = CASE
            WHEN admin_login_attempts.window_started_at < NOW() - make_interval(mins => ${LOGIN_WINDOW_MINUTES})
              THEN NOW()
            ELSE admin_login_attempts.window_started_at
          END,
          blocked_until = CASE
            WHEN admin_login_attempts.blocked_until > NOW()
              THEN admin_login_attempts.blocked_until
            WHEN (
              CASE
                WHEN admin_login_attempts.window_started_at < NOW() - make_interval(mins => ${LOGIN_WINDOW_MINUTES})
                  THEN 1
                ELSE admin_login_attempts.attempt_count + 1
              END
            ) >= ${key.limit}
              THEN NOW() + make_interval(mins => ${LOGIN_BLOCK_MINUTES})
            ELSE NULL
          END,
          updated_at = NOW()
      `)
    )
  );

  await prisma.$executeRaw(Prisma.sql`
    DELETE FROM admin_login_attempts
    WHERE updated_at < NOW() - make_interval(days => ${LOGIN_ATTEMPT_RETENTION_DAYS})
  `);
}

export async function clearAdminLoginFailures(email: string, ipAddress: string) {
  const keys = getLoginThrottleKeys(email, ipAddress);

  await prisma.$executeRaw(Prisma.sql`
    DELETE FROM admin_login_attempts
    WHERE key_hash IN (${Prisma.join(keys.map((key) => key.keyHash))})
  `);
}

export function isTrustedDeviceUsable(
  device: { userId: string; expiresAt: Date; failureCount: number } | null,
  userId: string,
  now = new Date(),
) {
  return Boolean(
    device &&
      device.userId === userId &&
      device.expiresAt.getTime() > now.getTime() &&
      device.failureCount < TRUSTED_DEVICE_MAX_FAILURES,
  );
}

export async function findTrustedDevice(userId: string) {
  const cookieStore = await cookies();
  const token = readCookieByNames(
    cookieStore,
    getAdminTrustedDeviceCookieNames().readNames,
  );

  if (!token) {
    return null;
  }

  const device = await prisma.adminTrustedDevice.findUnique({
    where: {
      tokenHash: hashSessionToken(token),
    },
    select: {
      id: true,
      userId: true,
      expiresAt: true,
      failureCount: true,
    },
  });

  return device && isTrustedDeviceUsable(device, userId) ? device : null;
}

export async function recordTrustedDeviceFailure(deviceId: string) {
  const device = await prisma.adminTrustedDevice.update({
    where: {
      id: deviceId,
    },
    data: {
      failureCount: {
        increment: 1,
      },
    },
    select: {
      failureCount: true,
    },
  });

  if (device.failureCount >= TRUSTED_DEVICE_MAX_FAILURES) {
    await prisma.adminTrustedDevice.deleteMany({
      where: {
        id: deviceId,
      },
    });
  }
}

export async function rememberTrustedDevice(userId: string, existingDeviceId: string | null) {
  const now = new Date();
  const expiresAt = new Date(now.getTime() + TRUSTED_DEVICE_DAYS * 24 * 60 * 60 * 1000);
  const cookieStore = await cookies();
  const deviceCookieConfig = getAdminTrustedDeviceCookieNames();
  let token = readCookieByNames(cookieStore, deviceCookieConfig.readNames);

  if (existingDeviceId && token) {
    await prisma.adminTrustedDevice.update({
      where: {
        id: existingDeviceId,
      },
      data: {
        failureCount: 0,
        lastUsedAt: now,
        expiresAt,
      },
    });
  } else {
    token = randomBytes(32).toString("hex");

    await prisma.adminTrustedDevice.create({
      data: {
        userId,
        tokenHash: hashSessionToken(token),
        lastUsedAt: now,
        expiresAt,
      },
    });
  }

  await prisma.adminTrustedDevice.deleteMany({
    where: {
      expiresAt: {
        lte: now,
      },
    },
  });

  const surplusDevices = await prisma.adminTrustedDevice.findMany({
    where: {
      userId,
    },
    orderBy: {
      lastUsedAt: "desc",
    },
    skip: MAX_TRUSTED_DEVICES,
    select: {
      id: true,
    },
  });

  if (surplusDevices.length > 0) {
    await prisma.adminTrustedDevice.deleteMany({
      where: {
        id: {
          in: surplusDevices.map((device) => device.id),
        },
      },
    });
  }

  cookieStore.set(deviceCookieConfig.writeName, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: deviceCookieConfig.hostLocked || process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  });
  if (deviceCookieConfig.hostLocked) {
    cookieStore.delete(TRUSTED_DEVICE_COOKIE_NAME);
  }
}

const SCRYPT_DEFAULT_COST = 16384;
const SCRYPT_DEFAULT_BLOCK_SIZE = 8;
const SCRYPT_DEFAULT_PARALLELIZATION = 1;
const SCRYPT_MAX_MEM_BYTES = 64 * 1024 * 1024;

export function verifyPassword(password: string, passwordHash: string) {
  const parts = passwordHash.split(":");

  let cost = SCRYPT_DEFAULT_COST;
  let blockSize = SCRYPT_DEFAULT_BLOCK_SIZE;
  let parallelization = SCRYPT_DEFAULT_PARALLELIZATION;
  let salt = "";
  let storedHash = "";

  if (parts.length === 3 && parts[0] === "scrypt") {
    salt = parts[1];
    storedHash = parts[2];
  } else if (parts.length === 6 && parts[0] === "scrypt") {
    cost = Number(parts[1]);
    blockSize = Number(parts[2]);
    parallelization = Number(parts[3]);
    salt = parts[4];
    storedHash = parts[5];

    if (
      !Number.isInteger(cost) ||
      cost < 16384 ||
      cost > 131072 ||
      (cost & (cost - 1)) !== 0 ||
      !Number.isInteger(blockSize) ||
      blockSize < 1 ||
      blockSize > 32 ||
      !Number.isInteger(parallelization) ||
      parallelization < 1 ||
      parallelization > 16
    ) {
      return false;
    }
  } else {
    return false;
  }

  if (!salt || !/^[0-9a-f]+$/i.test(storedHash) || storedHash.length % 2 !== 0) {
    return false;
  }

  try {
    const inputHash = scryptSync(password, salt, 64, {
      N: cost,
      r: blockSize,
      p: parallelization,
      maxmem: SCRYPT_MAX_MEM_BYTES,
    });
    const storedBuffer = Buffer.from(storedHash, "hex");

    if (inputHash.length !== storedBuffer.length) {
      return false;
    }

    return timingSafeEqual(inputHash, storedBuffer);
  } catch {
    return false;
  }
}

export function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64, {
    N: SCRYPT_DEFAULT_COST,
    r: SCRYPT_DEFAULT_BLOCK_SIZE,
    p: SCRYPT_DEFAULT_PARALLELIZATION,
    maxmem: SCRYPT_MAX_MEM_BYTES,
  }).toString("hex");

  return `scrypt:${SCRYPT_DEFAULT_COST}:${SCRYPT_DEFAULT_BLOCK_SIZE}:${SCRYPT_DEFAULT_PARALLELIZATION}:${salt}:${hash}`;
}

export function getAdminPasswordPolicyError(password: string) {
  if (password.length < 14) {
    return "新密码至少需要 14 个字符。";
  }

  if (password.length > 128) {
    return "新密码不能超过 128 个字符。";
  }

  if (!/[a-z]/.test(password) || !/[A-Z]/.test(password)) {
    return "新密码需要同时包含大写和小写英文字母。";
  }

  if (!/\d/.test(password) || !/[^A-Za-z0-9]/.test(password)) {
    return "新密码需要同时包含数字和符号。";
  }

  return null;
}

function hashSessionToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export async function createAdminSession(userId: string) {
  const token = randomBytes(32).toString("hex");
  const tokenHash = hashSessionToken(token);
  const expiresAt = new Date(Date.now() + getSessionHours() * 60 * 60 * 1000);

  await prisma.adminSession.deleteMany({
    where: {
      expiresAt: {
        lt: new Date(),
      },
    },
  });

  await prisma.adminSession.create({
    data: {
      userId,
      tokenHash,
      expiresAt,
    },
  });

  const staleSessions = await prisma.adminSession.findMany({
    where: {
      userId,
    },
    orderBy: {
      createdAt: "desc",
    },
    skip: MAX_ACTIVE_SESSIONS,
    select: {
      id: true,
    },
  });

  if (staleSessions.length > 0) {
    await prisma.adminSession.deleteMany({
      where: {
        id: {
          in: staleSessions.map((session) => session.id),
        },
      },
    });
  }

  const cookieStore = await cookies();
  const sessionCookieConfig = getAdminSessionCookieNames();

  cookieStore.set(sessionCookieConfig.writeName, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: sessionCookieConfig.hostLocked || process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
    priority: "high",
  });
  if (sessionCookieConfig.hostLocked) {
    cookieStore.delete(COOKIE_NAME);
  }
}

async function loadCurrentAdminUncached() {
  const cookieStore = await cookies();
  const token = readCookieByNames(
    cookieStore,
    getAdminSessionCookieNames().readNames,
  );

  if (!token) {
    return null;
  }

  const tokenHash = hashSessionToken(token);

  const session = await prisma.adminSession.findUnique({
    where: {
      tokenHash,
    },
    include: {
      user: true,
    },
  });

  if (!session) {
    return null;
  }

  if (session.expiresAt.getTime() < Date.now()) {
    await prisma.adminSession.deleteMany({
      where: {
        id: session.id,
      },
    });

    return null;
  }

  if (session.user.status !== "ACTIVE") {
    await prisma.adminSession.deleteMany({
      where: {
        id: session.id,
      },
    });

    return null;
  }

  return session.user;
}

const loadCurrentAdminForRequest =
  typeof reactCache === "function"
    ? reactCache(loadCurrentAdminUncached)
    : loadCurrentAdminUncached;

export async function getCurrentAdmin() {
  return loadCurrentAdminForRequest();
}

export async function requireAdmin(capability: AdminCapability = "read") {
  const admin = await getCurrentAdmin();

  if (!admin) {
    redirect("/admin-login");
  }

  if (!canAdmin(admin.role, capability)) redirect("/admin?permission=denied");
  return admin;
}

export async function changeCurrentAdminPassword({
  userId,
  currentPassword,
  newPassword,
}: {
  userId: string;
  currentPassword: string;
  newPassword: string;
}) {
  const cookieStore = await cookies();
  const token = readCookieByNames(
    cookieStore,
    getAdminSessionCookieNames().readNames,
  );

  if (!token) {
    return { ok: false as const, reason: "session" as const };
  }

  const tokenHash = hashSessionToken(token);
  const session = await prisma.adminSession.findUnique({
    where: {
      tokenHash,
    },
    include: {
      user: true,
    },
  });

  if (
    !session ||
    session.userId !== userId ||
    session.expiresAt.getTime() < Date.now() ||
    session.user.status !== "ACTIVE"
  ) {
    return { ok: false as const, reason: "session" as const };
  }

  if (!verifyPassword(currentPassword, session.user.passwordHash)) {
    return { ok: false as const, reason: "current" as const };
  }

  if (verifyPassword(newPassword, session.user.passwordHash)) {
    return { ok: false as const, reason: "unchanged" as const };
  }

  const deletedSessions = await prisma.$transaction(async (tx) => {
    await tx.adminUser.update({
      where: {
        id: userId,
      },
      data: {
        passwordHash: hashPassword(newPassword),
      },
    });

    const revoked = await tx.adminSession.deleteMany({
      where: {
        userId,
      },
    });
    const revokedDevices = await tx.adminTrustedDevice.deleteMany({
      where: {
        userId,
      },
    });

    await tx.auditLog.create({
      data: {
        actorId: userId,
        action: "change_password",
        targetType: "admin_user",
        targetId: userId,
        newValue: {
          otherSessionsRevoked: Math.max(0, revoked.count - 1),
          currentSessionRotated: true,
          trustedDevicesRevoked: revokedDevices.count,
        },
        note: "Administrator changed the account password from system settings.",
      },
    });

    return revoked.count;
  });

  await createAdminSession(userId);

  return {
    ok: true as const,
    revokedSessions: Math.max(0, deletedSessions - 1),
  };
}

export type AdminSessionSummary = {
  id: string;
  createdAt: Date;
  expiresAt: Date;
  isCurrent: boolean;
};

export type CurrentAdminSessionsSnapshot = {
  sessions: AdminSessionSummary[];
  trustedDeviceCount: number;
  maxActiveSessions: number;
};

export type RevokeAdminSessionResult =
  | { ok: true; revokedSessionId: string }
  | { ok: false; reason: "not_found" | "current_session" };

export type RevokeOtherAdminSessionsResult =
  | { ok: true; revokedSessions: number; revokedTrustedDevices: number }
  | { ok: false; reason: "missing_current_session" };

type AdminSessionDbClient = Pick<
  typeof prisma,
  "adminSession" | "adminTrustedDevice"
>;

export async function getCurrentAdminSessions(
  userId: string,
): Promise<CurrentAdminSessionsSnapshot> {
  const now = new Date();
  const cookieStore = await cookies();
  const currentToken = readCookieByNames(
    cookieStore,
    getAdminSessionCookieNames().readNames,
  );
  const currentTokenHash = currentToken ? hashSessionToken(currentToken) : null;

  const [sessions, trustedDeviceCount] = await Promise.all([
    prisma.adminSession.findMany({
      where: {
        userId,
        expiresAt: {
          gt: now,
        },
      },
      orderBy: {
        createdAt: "desc",
      },
      select: {
        id: true,
        tokenHash: true,
        createdAt: true,
        expiresAt: true,
      },
    }),
    prisma.adminTrustedDevice.count({
      where: {
        userId,
        expiresAt: {
          gt: now,
        },
        failureCount: {
          lt: TRUSTED_DEVICE_MAX_FAILURES,
        },
      },
    }),
  ]);

  return {
    sessions: sessions.map((session) => ({
      id: session.id,
      createdAt: session.createdAt,
      expiresAt: session.expiresAt,
      isCurrent: Boolean(currentTokenHash && session.tokenHash === currentTokenHash),
    })),
    trustedDeviceCount,
    maxActiveSessions: MAX_ACTIVE_SESSIONS,
  };
}

export async function revokeAdminSessionById({
  userId,
  sessionId,
  db = prisma,
}: {
  userId: string;
  sessionId: string;
  db?: AdminSessionDbClient;
}): Promise<RevokeAdminSessionResult> {
  const normalizedId = sessionId.trim();
  if (!normalizedId) {
    return { ok: false, reason: "not_found" };
  }

  const cookieStore = await cookies();
  const currentToken = readCookieByNames(
    cookieStore,
    getAdminSessionCookieNames().readNames,
  );
  const currentTokenHash = currentToken ? hashSessionToken(currentToken) : null;

  const target = await db.adminSession.findFirst({
    where: {
      id: normalizedId,
      userId,
    },
    select: {
      id: true,
      tokenHash: true,
    },
  });

  if (!target) {
    return { ok: false, reason: "not_found" };
  }

  if (currentTokenHash && target.tokenHash === currentTokenHash) {
    return { ok: false, reason: "current_session" };
  }

  const deleted = await db.adminSession.deleteMany({
    where: {
      id: target.id,
      userId,
    },
  });

  if (deleted.count === 0) {
    return { ok: false, reason: "not_found" };
  }

  return { ok: true, revokedSessionId: target.id };
}

export async function revokeOtherAdminSessions({
  userId,
  db = prisma,
}: {
  userId: string;
  db?: AdminSessionDbClient;
}): Promise<RevokeOtherAdminSessionsResult> {
  const cookieStore = await cookies();
  const currentToken = readCookieByNames(
    cookieStore,
    getAdminSessionCookieNames().readNames,
  );
  if (!currentToken) {
    return { ok: false, reason: "missing_current_session" };
  }

  const currentTokenHash = hashSessionToken(currentToken);
  const currentSession = await db.adminSession.findFirst({
    where: {
      userId,
      tokenHash: currentTokenHash,
      expiresAt: {
        gt: new Date(),
      },
    },
    select: {
      id: true,
    },
  });

  if (!currentSession) {
    return { ok: false, reason: "missing_current_session" };
  }

  const deletedSessions = await db.adminSession.deleteMany({
    where: {
      userId,
      id: {
        not: currentSession.id,
      },
    },
  });

  const currentDeviceToken = readCookieByNames(
    cookieStore,
    getAdminTrustedDeviceCookieNames().readNames,
  );
  const currentDeviceHash = currentDeviceToken
    ? hashSessionToken(currentDeviceToken)
    : null;

  const deletedDevices = await db.adminTrustedDevice.deleteMany({
    where: currentDeviceHash
      ? {
          userId,
          tokenHash: {
            not: currentDeviceHash,
          },
        }
      : {
          userId,
        },
  });

  return {
    ok: true,
    revokedSessions: deletedSessions.count,
    revokedTrustedDevices: deletedDevices.count,
  };
}

export async function clearAdminSession() {
  const cookieStore = await cookies();
  const { readNames } = getAdminSessionCookieNames();
  const tokens = readAllCookieTokensByNames(cookieStore, readNames);

  if (tokens.length > 0) {
    await prisma.adminSession.deleteMany({
      where: {
        tokenHash: {
          in: tokens.map((token) => hashSessionToken(token)),
        },
      },
    });
  }

  for (const name of readNames) {
    cookieStore.delete(name);
  }
}
