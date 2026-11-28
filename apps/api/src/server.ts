import "dotenv/config";
import bcrypt from "bcryptjs";
import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import { randomInt, randomUUID } from "node:crypto";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import rateLimit from "express-rate-limit";
import helmet from "helmet";
import jwt from "jsonwebtoken";
import { createServer } from "node:http";
import { Server as SocketServer } from "socket.io";
import { Prisma, PrismaClient } from "@prisma/client";
import { buildDiscoveryProfilePreview, type DiscoveryProfilePreview } from "./discovery.js";
import { imageExtensionForMimeType, isValidImageUpload, MAX_IMAGE_UPLOAD_BYTES } from "./media.js";
import { isHttpOrigin, isSafeCssColor, isSafeProfileBlockLayout, isSafeProfileBlockStyle, isSafeProfileAssetUrl, resolveJwtSecret } from "./security.js";

const app = express();
const httpServer = createServer(app);
const port = Number(process.env.PORT ?? 4000);
const corsOrigin = process.env.CORS_ORIGIN ?? "http://localhost:5173";
const jwtSecret = process.env.JWT_SECRET;
const prisma = new PrismaClient();
const mediaDirectory = resolve(dirname(fileURLToPath(import.meta.url)), "../uploads");
const isProduction = process.env.NODE_ENV === "production";
const secureCookies = process.env.COOKIE_SECURE === "true" ||
  (isProduction && process.env.COOKIE_SECURE !== "false");

app.set("trust proxy", isProduction ? 1 : false);

if (isProduction && !isHttpOrigin(corsOrigin)) {
  throw new Error("Set CORS_ORIGIN to one exact HTTP or HTTPS origin before starting in production.");
}

if (!isProduction && (!jwtSecret || jwtSecret.startsWith("replace-"))) {
  console.warn("JWT_SECRET is using a development-only value. Set a random secret before deployment.");
}

const authSecret = resolveJwtSecret(jwtSecret, isProduction);

type AuthPayload = { sub: string };

function publicUser(user: {
  id: string;
  email: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  coverUrl: string | null;
  bio: string | null;
}) {
  return {
    id: user.id,
    email: user.email,
    username: user.username,
    displayName: user.displayName,
    avatarUrl: user.avatarUrl,
    coverUrl: user.coverUrl,
    bio: user.bio,
  };
}

function publicProfileUser(user: {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  coverUrl: string | null;
  bio: string | null;
}) {
  return {
    id: user.id,
    username: user.username,
    displayName: user.displayName,
    avatarUrl: user.avatarUrl,
    coverUrl: user.coverUrl,
    bio: user.bio,
  };
}

function setSession(response: express.Response, userId: string) {
  const token = jwt.sign({ sub: userId } satisfies AuthPayload, authSecret, {
    expiresIn: "7d",
  });
  response.cookie("inkrp_session", token, {
    httpOnly: true,
    sameSite: "lax",
    secure: secureCookies,
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

async function requireAuth(
  request: express.Request,
  response: express.Response,
  next: express.NextFunction,
) {
  const token = request.cookies?.inkrp_session as string | undefined;
  if (!token) return response.status(401).json({ error: "Authentication required." });

  try {
    const payload = jwt.verify(token, authSecret) as AuthPayload;
    const user = await prisma.user.findUnique({ where: { id: payload.sub } });
    if (!user) return response.status(401).json({ error: "Session is no longer valid." });
    response.locals.user = user;
    return next();
  } catch (error: unknown) {
    if (error instanceof jwt.JsonWebTokenError) {
      return response.status(401).json({ error: "Session is invalid or expired." });
    }
    return next(error);
  }
}

app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      imgSrc: ["'self'", "data:", "https:", "http:"],
      mediaSrc: ["'self'", "https:", "http:"],
      frameSrc: ["'self'", "https://www.youtube-nocookie.com", "https://player.vimeo.com", "https://open.spotify.com"],
    },
  },
}));
app.use(cors({ origin: corsOrigin, credentials: true }));
app.use(express.json({ limit: "1mb" }));
app.use(cookieParser());
app.use(
  "/api",
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 300,
    standardHeaders: "draft-7",
    legacyHeaders: false,
  }),
);
const loginRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Too many sign-in attempts. Try again later." },
});
const registerRateLimit = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Too many account creation attempts. Try again later." },
});
const mediaUploadRateLimit = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 30,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Too many image uploads. Try again later." },
});

app.get("/api/health", asyncHandler(async (_request, response) => {
  await prisma.$queryRaw`SELECT 1`;
  response.json({ status: "ok", service: "inkrp-api", database: "ok" });
}));

app.post(
  "/api/media",
  requireAuth,
  mediaUploadRateLimit,
  express.raw({
    type: ["image/gif", "image/jpeg", "image/png", "image/webp"],
    limit: MAX_IMAGE_UPLOAD_BYTES,
  }),
  asyncHandler(async (request, response) => {
    const mimeType = request.get("content-type")?.split(";", 1)[0].trim().toLowerCase() ?? "";
    const data = Buffer.isBuffer(request.body) ? request.body : undefined;
    const extension = imageExtensionForMimeType(mimeType);
    if (!data || !extension || !isValidImageUpload(mimeType, data)) {
      return response.status(400).json({ error: "Upload a valid JPEG, PNG, WebP, or GIF image." });
    }

    await mkdir(mediaDirectory, { recursive: true });
    const fileName = `${randomUUID()}.${extension}`;
    const filePath = join(mediaDirectory, fileName);
    await writeFile(filePath, data, { flag: "wx" });

    let media: Prisma.MediaGetPayload<{}>;
    try {
      media = await prisma.$transaction(async (transaction) => {
        const created = await transaction.media.create({
          data: {
            ownerId: response.locals.user.id,
            kind: "image",
            fileName,
            mimeType,
            size: data.length,
            url: "",
          },
        });
        return transaction.media.update({
          where: { id: created.id },
          data: { url: `/api/media/${created.id}` },
        });
      });
    } catch (error: unknown) {
      try {
        await unlink(filePath);
      } catch (cleanupError: unknown) {
        console.error("Failed to remove an unregistered image upload.", cleanupError);
      }
      throw error;
    }

    return response.status(201).json({
      media: { id: media.id, url: media.url, mimeType: media.mimeType, size: media.size },
    });
  }),
);

app.get("/api/media", requireAuth, asyncHandler(async (_request, response) => {
  const media = await prisma.media.findMany({
    where: { ownerId: response.locals.user.id },
    select: { id: true, url: true, mimeType: true, size: true, createdAt: true },
    orderBy: { createdAt: "desc" },
  });
  response.json({ media });
}));

app.delete("/api/media/:mediaId", requireAuth, asyncHandler(async (request, response) => {
  const media = await prisma.media.findUnique({ where: { id: String(request.params.mediaId) } });
  if (!media || media.ownerId !== response.locals.user.id) {
    return response.status(404).json({ error: "Image not found." });
  }

  const owner = await prisma.user.findUnique({
    where: { id: response.locals.user.id },
    select: {
      avatarUrl: true,
      coverUrl: true,
      profile: { select: { theme: true, blocks: { select: { config: true } } } },
    },
  });
  const theme = owner?.profile?.theme;
  const referencedInTheme = isJsonObject(theme) && theme.backgroundImageUrl === media.url;
  const referencedInBlocks = owner?.profile?.blocks.some(({ config }) => {
    if (!isJsonObject(config)) return false;
    return config.url === media.url ||
      (Array.isArray(config.images) && config.images.includes(media.url));
  }) ?? false;
  if (
    owner?.avatarUrl === media.url ||
    owner?.coverUrl === media.url ||
    referencedInTheme ||
    referencedInBlocks
  ) {
    return response.status(409).json({ error: "Remove this image from your profile before deleting it." });
  }

  const extension = imageExtensionForMimeType(media.mimeType);
  if (
    !extension ||
    !new RegExp(`^[\\da-f]{8}-[\\da-f]{4}-[\\da-f]{4}-[\\da-f]{4}-[\\da-f]{12}\\.${extension}$`, "i").test(media.fileName)
  ) {
    return response.status(404).json({ error: "Image not found." });
  }

  await prisma.media.delete({ where: { id: media.id } });
  try {
    await unlink(join(mediaDirectory, media.fileName));
  } catch (error: unknown) {
    if (typeof error !== "object" || error === null || !("code" in error) || error.code !== "ENOENT") {
      console.error("Image record was removed, but its stored file could not be deleted.", error);
      return response.status(500).json({ error: "Image record was removed, but its stored file could not be deleted." });
    }
  }
  return response.status(204).end();
}));

app.get("/api/media/:mediaId", asyncHandler(async (request, response) => {
  const media = await prisma.media.findUnique({ where: { id: String(request.params.mediaId) } });
  if (!media) return response.status(404).json({ error: "Image not found." });

  const extension = imageExtensionForMimeType(media.mimeType);
  if (
    !extension ||
    !new RegExp(`^[\\da-f]{8}-[\\da-f]{4}-[\\da-f]{4}-[\\da-f]{4}-[\\da-f]{12}\\.${extension}$`, "i").test(media.fileName)
  ) {
    return response.status(404).json({ error: "Image not found." });
  }

  let data: Buffer;
  try {
    data = await readFile(join(mediaDirectory, media.fileName));
  } catch (error: unknown) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "ENOENT") {
      return response.status(404).json({ error: "Image not found." });
    }
    throw error;
  }

  return response
    .set("Content-Type", media.mimeType)
    .set("X-Content-Type-Options", "nosniff")
    .set("Cache-Control", "public, max-age=31536000, immutable")
    .send(data);
}));

app.post("/api/auth/register", registerRateLimit, asyncHandler(async (request, response) => {
  if (!isJsonObject(request.body)) return response.status(400).json({ error: "Request body must be a JSON object." });
  const { email, username, displayName, password } = request.body;

  if (
    typeof email !== "string" ||
    typeof username !== "string" ||
    typeof displayName !== "string" ||
    typeof password !== "string"
  ) {
    return response.status(400).json({ error: "All account fields are required." });
  }

  const normalizedEmail = email.trim().toLowerCase();
  const normalizedUsername = username.trim().toLowerCase();
  const normalizedDisplayName = displayName.trim();

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    return response.status(400).json({ error: "Enter a valid email address." });
  }
  if (!/^[a-zA-Z0-9_.-]{3,30}$/.test(normalizedUsername)) {
    return response.status(400).json({ error: "Username must contain 3–30 letters, numbers, dots, dashes or underscores." });
  }
  if (normalizedDisplayName.length < 2 || normalizedDisplayName.length > 60) {
    return response.status(400).json({ error: "Display name must contain 2–60 characters." });
  }
  if (password.length < 8 || password.length > 128) {
    return response.status(400).json({ error: "Password must contain 8–128 characters." });
  }

  let user: Prisma.UserGetPayload<{}>;
  try {
    const passwordHash = await bcrypt.hash(password, 12);
    user = await prisma.user.create({
      data: {
        email: normalizedEmail,
        username: normalizedUsername,
        displayName: normalizedDisplayName,
        passwordHash,
        profile: { create: { theme: {}, blocks: { create: [] } } },
      },
    });
  } catch (error: unknown) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "P2002"
    ) {
      return response.status(409).json({ error: "Email or username is already in use." });
    }
    throw error;
  }
  setSession(response, user.id);
  return response.status(201).json({ user: publicUser(user) });
}));

app.post("/api/auth/login", loginRateLimit, asyncHandler(async (request, response) => {
  if (!isJsonObject(request.body)) return response.status(400).json({ error: "Request body must be a JSON object." });
  const { identifier, password } = request.body;

  if (typeof identifier !== "string" || typeof password !== "string") {
    return response.status(400).json({ error: "Email or username and password are required." });
  }

  const normalizedIdentifier = identifier.trim().toLowerCase();
  const user = await prisma.user.findFirst({
    where: {
      OR: [{ email: normalizedIdentifier }, { username: normalizedIdentifier }],
    },
  });

  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    return response.status(401).json({ error: "Incorrect email, username or password." });
  }

  setSession(response, user.id);
  return response.json({ user: publicUser(user) });
}));

app.get("/api/auth/me", requireAuth, (request, response) => {
  response.json({ user: publicUser(response.locals.user) });
});

app.post("/api/auth/logout", (_request, response) => {
  response.clearCookie("inkrp_session", {
    httpOnly: true,
    sameSite: "lax",
    secure: secureCookies,
  });
  response.status(204).end();
});

const blockTypes = new Set([
  "ProfileHeader",
  "HeaderBlock",
  "TextBlock",
  "ImageBlock",
  "GalleryBlock",
  "VideoBlock",
  "MusicBlock",
  "GameCollectionBlock",
  "AnimeCollectionBlock",
  "MovieCollectionBlock",
  "QuoteBlock",
  "LinkBlock",
  "InterestBlock",
  "SocialLinksBlock",
  "DividerBlock",
  "CardBlock",
]);

function isJsonObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asyncHandler(
  handler: (request: express.Request, response: express.Response, next: express.NextFunction) => Promise<unknown>,
) {
  return (request: express.Request, response: express.Response, next: express.NextFunction) => {
    Promise.resolve(handler(request, response, next)).catch(next);
  };
}

app.get("/api/profile/me", requireAuth, asyncHandler(async (_request, response) => {
  const user = response.locals.user;
  const profile = await prisma.profile.findUnique({
    where: { userId: user.id },
    include: {
      blocks: { orderBy: { position: "asc" } },
    },
  });
  const interests = await prisma.userInterest.findMany({
    where: { userId: user.id },
    include: { interest: true },
  });

  response.json({
    user: publicUser(user),
    profile: profile ?? { theme: {}, isPrivate: false, blocks: [] },
    interests: interests.map(({ interest }) => ({
      id: interest.id,
      name: interest.name,
      slug: interest.slug,
    })),
  });
}));

app.put("/api/profile/me", requireAuth, asyncHandler(async (request, response) => {
  const user = response.locals.user;
  if (!isJsonObject(request.body)) return response.status(400).json({ error: "Request body must be a JSON object." });
  const body = request.body;

  if (body.displayName !== undefined && (typeof body.displayName !== "string" || body.displayName.trim().length < 2 || body.displayName.trim().length > 60)) {
    return response.status(400).json({ error: "Display name must contain 2–60 characters." });
  }
  if (body.bio !== undefined && body.bio !== null && (typeof body.bio !== "string" || body.bio.length > 500)) {
    return response.status(400).json({ error: "Bio must contain at most 500 characters." });
  }
  if (body.theme !== undefined && !isJsonObject(body.theme)) {
    return response.status(400).json({ error: "Theme must be a JSON object." });
  }
  if (
    isJsonObject(body.theme) &&
    body.theme.background !== undefined &&
    (typeof body.theme.background !== "string" || !isSafeCssColor(body.theme.background))
  ) {
    return response.status(400).json({ error: "Profile background must be a CSS color or supported gradient." });
  }
  if (
    isJsonObject(body.theme) &&
    body.theme.backgroundSize !== undefined &&
    body.theme.backgroundSize !== "cover" &&
    body.theme.backgroundSize !== "contain"
  ) {
    return response.status(400).json({ error: "Profile background fit must be cover or contain." });
  }
  if (
    isJsonObject(body.theme) &&
    body.theme.backgroundImageUrl !== undefined &&
    body.theme.backgroundImageUrl !== null &&
    (typeof body.theme.backgroundImageUrl !== "string" ||
      (body.theme.backgroundImageUrl.trim() !== "" && !isSafeProfileAssetUrl(body.theme.backgroundImageUrl.trim())))
  ) {
    return response.status(400).json({ error: "Invalid profile background image URL." });
  }
  if (
    isJsonObject(body.theme) &&
    body.theme.columns !== undefined &&
    body.theme.columns !== 1 &&
    body.theme.columns !== 2 &&
    body.theme.columns !== 3
  ) {
    return response.status(400).json({ error: "Profile layout must use one, two, or three columns." });
  }
  if (
    isJsonObject(body.theme) &&
    body.theme.layoutMode !== undefined &&
    body.theme.layoutMode !== "columns" &&
    body.theme.layoutMode !== "freeform"
  ) {
    return response.status(400).json({ error: "Profile layout mode must be columns or freeform." });
  }
  const imagePositionFields = [
    "avatarPositionX", "avatarPositionY", "coverPositionX", "coverPositionY",
    "backgroundPositionX", "backgroundPositionY",
  ];
  const theme = isJsonObject(body.theme) ? body.theme : undefined;
  if (theme && imagePositionFields.some((field) => {
    const position = theme[field];
    return position !== undefined && (typeof position !== "number" || position < 0 || position > 100);
  })) {
    return response.status(400).json({ error: "Image positioning values must be between 0 and 100." });
  }
  if (body.theme !== undefined && JSON.stringify(body.theme).length > 16000) {
    return response.status(400).json({ error: "Theme configuration is too large." });
  }
  if (body.isPrivate !== undefined && typeof body.isPrivate !== "boolean") {
    return response.status(400).json({ error: "isPrivate must be a boolean." });
  }
  if (
    body.avatarUrl !== undefined &&
    body.avatarUrl !== null &&
    (typeof body.avatarUrl !== "string" ||
      body.avatarUrl.length > 2048 ||
    (body.avatarUrl.trim() !== "" && !isSafeProfileAssetUrl(body.avatarUrl.trim())))
  ) {
    return response.status(400).json({ error: "Invalid avatar URL." });
  }
  if (
    body.coverUrl !== undefined &&
    body.coverUrl !== null &&
    (typeof body.coverUrl !== "string" ||
      body.coverUrl.length > 2048 ||
    (body.coverUrl.trim() !== "" && !isSafeProfileAssetUrl(body.coverUrl.trim())))
  ) {
    return response.status(400).json({ error: "Invalid cover URL." });
  }
  if (body.blocks !== undefined && !Array.isArray(body.blocks)) {
    return response.status(400).json({ error: "Blocks must be an array." });
  }
  if (Array.isArray(body.blocks) && body.blocks.length > 40) {
    return response.status(400).json({ error: "A profile can contain at most 40 blocks." });
  }

  const blocks = body.blocks as unknown[] | undefined;
  if (blocks) {
    const positions = new Set<number>();
    for (const block of blocks) {
      if (!isJsonObject(block)) return response.status(400).json({ error: "Invalid block." });
      if (typeof block.type !== "string" || !blockTypes.has(block.type)) {
        return response.status(400).json({ error: "Unknown block type." });
      }
      if (typeof block.position !== "number" || !Number.isInteger(block.position) || block.position < 0) {
        return response.status(400).json({ error: "Invalid block position." });
      }
      if (typeof block.visible !== "boolean" || !isJsonObject(block.config)) {
        return response.status(400).json({ error: "Invalid block configuration." });
      }
      if (positions.has(block.position)) {
        return response.status(400).json({ error: "Block positions must be unique." });
      }
      positions.add(block.position);
      if (JSON.stringify(block.config).length > 16000) {
        return response.status(400).json({ error: "Block configuration is too large." });
      }
      if (!isSafeProfileBlockStyle(block.config)) {
        return response.status(400).json({ error: "Block appearance and text settings are invalid." });
      }
      if ("url" in block.config) {
        const url = block.config.url;
        if (typeof url !== "string" || (url.trim() !== "" && !isSafeProfileAssetUrl(url.trim()))) {
          return response.status(400).json({ error: "Block links must use a valid HTTP or HTTPS URL." });
        }
      }
      if (block.config.column !== undefined) {
        const column = block.config.column;
        const maxColumns = typeof theme?.columns === "number" ? theme.columns : 1;
        if (typeof column !== "number" || !Number.isInteger(column) || column < 1 || column > maxColumns) {
          return response.status(400).json({ error: "Block column is outside the selected profile layout." });
        }
      }
      if (!isSafeProfileBlockLayout(block.config)) {
        return response.status(400).json({ error: "Freeform block layout values are invalid." });
      }
      if (block.type === "GalleryBlock" && block.config.images !== undefined) {
        const images = block.config.images;
        if (
          !Array.isArray(images) ||
          images.length > 12 ||
          images.some((image) => typeof image !== "string" || !isSafeProfileAssetUrl(image))
        ) {
          return response.status(400).json({ error: "Gallery images must be valid HTTP, HTTPS, or uploaded image URLs." });
        }
      }
      for (const field of ["positionX", "positionY"]) {
        const position = block.config[field];
        if (position !== undefined && (typeof position !== "number" || position < 0 || position > 100)) {
          return response.status(400).json({ error: "Image positioning values must be between 0 and 100." });
        }
      }
    }
  }

  const updatedUser = await prisma.user.update({
    where: { id: user.id },
    data: {
      ...(typeof body.displayName === "string" ? { displayName: body.displayName.trim() } : {}),
      ...(body.bio !== undefined ? { bio: typeof body.bio === "string" ? body.bio.trim() : null } : {}),
      ...(typeof body.avatarUrl === "string" || body.avatarUrl === null
        ? { avatarUrl: typeof body.avatarUrl === "string" && body.avatarUrl.trim() ? body.avatarUrl.trim() : null }
        : {}),
      ...(typeof body.coverUrl === "string" || body.coverUrl === null
        ? { coverUrl: typeof body.coverUrl === "string" && body.coverUrl.trim() ? body.coverUrl.trim() : null }
        : {}),
    },
  });

  const profile = await prisma.profile.upsert({
    where: { userId: user.id },
    create: {
      userId: user.id,
      theme: isJsonObject(body.theme) ? (body.theme as Prisma.JsonObject) : {},
      isPrivate: typeof body.isPrivate === "boolean" ? body.isPrivate : false,
    },
    update: {
      ...(isJsonObject(body.theme) ? { theme: body.theme as Prisma.JsonObject } : {}),
      ...(typeof body.isPrivate === "boolean" ? { isPrivate: body.isPrivate } : {}),
    },
  });

  if (blocks) {
    await prisma.profileBlock.deleteMany({ where: { profileId: profile.id } });
    await prisma.profileBlock.createMany({
      data: blocks.map((block, index) => {
        const value = block as Record<string, unknown>;
        return {
          profileId: profile.id,
          type: value.type as string,
          position: typeof value.position === "number" ? value.position : index,
          visible: value.visible as boolean,
          config: value.config as Prisma.JsonObject,
        };
      }),
    });
  }

  const savedProfile = await prisma.profile.findUnique({
    where: { id: profile.id },
    include: { blocks: { orderBy: { position: "asc" } } },
  });
  const interests = await prisma.userInterest.findMany({
    where: { userId: user.id },
    include: { interest: true },
  });

  response.json({
    user: publicUser(updatedUser),
    profile: savedProfile,
    interests: interests.map(({ interest }) => ({
      id: interest.id,
      name: interest.name,
      slug: interest.slug,
    })),
  });
}));

app.get("/api/interests", asyncHandler(async (_request, response) => {
  const interests = await prisma.interest.findMany({ orderBy: { name: "asc" } });
  response.json({ interests });
}));

app.post("/api/interests/custom", requireAuth, asyncHandler(async (request, response) => {
  if (!isJsonObject(request.body)) return response.status(400).json({ error: "Request body must be a JSON object." });
  const { name } = request.body;
  if (typeof name !== "string" || name.trim().length < 2 || name.trim().length > 40) {
    return response.status(400).json({ error: "Interest name must contain 2–40 characters." });
  }

  const normalizedName = name.trim();
  const slug = normalizedName
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  if (!slug) return response.status(400).json({ error: "Interest name is not usable." });

  const interest = await prisma.interest.upsert({
    where: { slug },
    update: {},
    create: { name: normalizedName, slug },
  });
  response.status(201).json({ interest });
}));

app.put("/api/profile/me/interests", requireAuth, asyncHandler(async (request, response) => {
  const user = response.locals.user;
  if (!isJsonObject(request.body)) return response.status(400).json({ error: "Request body must be a JSON object." });
  const { interestIds } = request.body;
  if (!Array.isArray(interestIds) || !interestIds.every((id) => typeof id === "string")) {
    return response.status(400).json({ error: "interestIds must be an array of strings." });
  }

  const uniqueIds = [...new Set(interestIds)].slice(0, 30);
  const existing = await prisma.interest.findMany({
    where: { id: { in: uniqueIds } },
    select: { id: true },
  });
  if (existing.length !== uniqueIds.length) {
    return response.status(400).json({ error: "One or more interests do not exist." });
  }

  await prisma.userInterest.deleteMany({ where: { userId: user.id } });
  await prisma.userInterest.createMany({
    data: existing.map(({ id }) => ({ userId: user.id, interestId: id })),
  });

  const interests = await prisma.interest.findMany({
    where: { id: { in: uniqueIds } },
    orderBy: { name: "asc" },
  });
  response.json({ interests });
}));

const discoveryInclude = {
  interests: { include: { interest: true } },
  _count: { select: { followers: true } },
} satisfies Prisma.UserInclude;

type DiscoveryCandidate = Prisma.UserGetPayload<{ include: typeof discoveryInclude }>;

type DiscoveryUser = {
  id: string;
  username: string;
  displayName: string;
  bio: string | null;
  avatarUrl: string | null;
  coverUrl: string | null;
  followers: number;
  interests: string[];
  compatibility: number | null;
  sharedInterests: string[];
  isNew: boolean;
  profilePreview: DiscoveryProfilePreview | null;
};

function compatibilityFor(candidate: DiscoveryCandidate, ownInterests: Map<string, string>) {
  const candidateInterests = new Map(
    candidate.interests.map(({ interest }) => [interest.slug, interest.name]),
  );
  const sharedSlugs = [...ownInterests.keys()].filter((slug) => candidateInterests.has(slug));
  const unionSize = new Set([...ownInterests.keys(), ...candidateInterests.keys()]).size;

  return {
    compatibility: unionSize === 0 ? null : Math.round((sharedSlugs.length / unionSize) * 100),
    sharedInterests: sharedSlugs.map((slug) => candidateInterests.get(slug) ?? ownInterests.get(slug) ?? slug),
  };
}

function toDiscoveryUser(candidate: DiscoveryCandidate, ownInterests: Map<string, string>): DiscoveryUser {
  const compatibility = compatibilityFor(candidate, ownInterests);
  const newProfileThreshold = Date.now() - 30 * 24 * 60 * 60 * 1000;

  return {
    id: candidate.id,
    username: candidate.username,
    displayName: candidate.displayName,
    bio: candidate.bio,
    avatarUrl: candidate.avatarUrl,
    coverUrl: candidate.coverUrl,
    followers: candidate._count.followers,
    interests: candidate.interests.map(({ interest }) => interest.name),
    ...compatibility,
    isNew: candidate.createdAt.getTime() >= newProfileThreshold,
    profilePreview: null,
  };
}

async function addDiscoveryProfilePreviews(profiles: DiscoveryUser[]) {
  if (!profiles.length) return profiles;

  const previews = await prisma.user.findMany({
    where: { id: { in: profiles.map(({ id }) => id) } },
    select: {
      id: true,
      profile: {
        select: {
          theme: true,
          blocks: {
            where: {
              visible: true,
              type: { in: ["TextBlock", "QuoteBlock", "ImageBlock", "GalleryBlock"] },
            },
            orderBy: { position: "asc" },
            take: 1,
            select: { type: true, config: true },
          },
        },
      },
    },
  });
  const previewByUserId = new Map<string, DiscoveryProfilePreview | null>();

  for (const { id, profile } of previews) {
    previewByUserId.set(id, buildDiscoveryProfilePreview(profile));
  }

  return profiles.map((profile) => ({
    ...profile,
    profilePreview: previewByUserId.get(profile.id) ?? null,
  }));
}

function readDiscoveryFilters(request: express.Request) {
  const rawSearch = request.query.q;
  if (rawSearch !== undefined && typeof rawSearch !== "string") {
    return { error: "Search query must be a single string." };
  }
  const query = typeof rawSearch === "string" ? rawSearch.trim() : "";
  if (query.length > 100) return { error: "Search query must be at most 100 characters." };

  const rawInterests = request.query.interests;
  const rawInterestValues = rawInterests === undefined
    ? []
    : Array.isArray(rawInterests) ? rawInterests : [rawInterests];
  if (rawInterestValues.some((value) => typeof value !== "string")) {
    return { error: "Interest filters must be strings." };
  }
  const interestSlugs = rawInterestValues.flatMap((value) =>
    typeof value === "string" ? value.split(",").map((slug) => slug.trim()) : [],
  );
  if (interestSlugs.length > 20 || interestSlugs.some((slug) => !/^[a-z0-9][a-z0-9-]{0,39}$/i.test(slug))) {
    return { error: "Interest filters are invalid." };
  }

  return { query, interestSlugs: [...new Set(interestSlugs)] };
}

function discoveryWhere(userId: string, query: string, interestSlugs: string[]): Prisma.UserWhereInput {
  const conditions: Prisma.UserWhereInput[] = [
    { id: { not: userId } },
    { OR: [{ profile: null }, { profile: { is: { isPrivate: false } } }] },
  ];

  if (query) {
    conditions.push({
      OR: [
        { username: { contains: query, mode: "insensitive" } },
        { displayName: { contains: query, mode: "insensitive" } },
        { bio: { contains: query, mode: "insensitive" } },
        { interests: { some: { interest: { name: { contains: query, mode: "insensitive" } } } } },
      ],
    });
  }
  if (interestSlugs.length) {
    conditions.push({
      interests: { some: { interest: { slug: { in: interestSlugs } } } },
    });
  }

  return { AND: conditions };
}

async function getOwnInterestMap(userId: string) {
  const interests = await prisma.userInterest.findMany({
    where: { userId },
    select: { interest: { select: { name: true, slug: true } } },
  });
  return new Map(interests.map(({ interest }) => [interest.slug, interest.name]));
}

function shuffle<T>(values: T[]) {
  for (let index = values.length - 1; index > 0; index -= 1) {
    const swapIndex = randomInt(index + 1);
    [values[index], values[swapIndex]] = [values[swapIndex], values[index]];
  }
  return values;
}

app.get("/api/users/discover", requireAuth, asyncHandler(async (request, response) => {
  const filters = readDiscoveryFilters(request);
  if ("error" in filters) return response.status(400).json({ error: filters.error });

  const page = Number(request.query.page ?? 1);
  const pageSize = Number(request.query.pageSize ?? 9);
  if (!Number.isInteger(page) || page < 1 || !Number.isInteger(pageSize) || pageSize < 1 || pageSize > 30) {
    return response.status(400).json({ error: "Page and pageSize must be positive integers; pageSize cannot exceed 30." });
  }

  const requestedSort = request.query.sort ?? "recent";
  if (typeof requestedSort !== "string" || !["recent", "followers", "compatibility", "random"].includes(requestedSort)) {
    return response.status(400).json({ error: "Sort must be recent, followers, compatibility or random." });
  }

  const currentUserId = response.locals.user.id as string;
  const where = discoveryWhere(currentUserId, filters.query, filters.interestSlugs);
  const ownInterests = await getOwnInterestMap(currentUserId);
  const sort = requestedSort as "recent" | "followers" | "compatibility" | "random";
  const offset = (page - 1) * pageSize;

  if (sort === "compatibility" || sort === "random") {
    const scanLimit = 1000;
    const [total, candidates] = await Promise.all([
      prisma.user.count({ where }),
      prisma.user.findMany({
        where,
        include: discoveryInclude,
        orderBy: { createdAt: "desc" },
        take: scanLimit,
      }),
    ]);
    const profiles = candidates.map((candidate) => toDiscoveryUser(candidate, ownInterests));
    if (sort === "random") shuffle(profiles);
    else profiles.sort((left, right) => (right.compatibility ?? -1) - (left.compatibility ?? -1));

    return response.json({
      profiles: await addDiscoveryProfilePreviews(profiles.slice(offset, offset + pageSize)),
      page,
      pageSize,
      total: candidates.length,
      truncated: total > candidates.length,
    });
  }

  const [total, candidates] = await Promise.all([
    prisma.user.count({ where }),
    prisma.user.findMany({
      where,
      include: discoveryInclude,
      orderBy: sort === "followers"
        ? { followers: { _count: "desc" } }
        : { createdAt: "desc" },
      skip: offset,
      take: pageSize,
    }),
  ]);
  return response.json({
    profiles: await addDiscoveryProfilePreviews(candidates.map((candidate) => toDiscoveryUser(candidate, ownInterests))),
    page,
    pageSize,
    total,
    truncated: false,
  });
}));

app.get("/api/users/recommended", requireAuth, asyncHandler(async (request, response) => {
  const limit = Number(request.query.limit ?? 6);
  if (!Number.isInteger(limit) || limit < 1 || limit > 30) {
    return response.status(400).json({ error: "Limit must be an integer between 1 and 30." });
  }

  const currentUserId = response.locals.user.id as string;
  const ownInterests = await getOwnInterestMap(currentUserId);
  const candidates = await prisma.user.findMany({
    where: discoveryWhere(currentUserId, "", []),
    include: discoveryInclude,
    orderBy: { createdAt: "desc" },
    take: 250,
  });
  const profiles = candidates
    .map((candidate) => toDiscoveryUser(candidate, ownInterests))
    .sort((left, right) => (right.compatibility ?? -1) - (left.compatibility ?? -1))
    .slice(0, limit);

  return response.json({ profiles: await addDiscoveryProfilePreviews(profiles) });
}));

const socialUserSelect = {
  id: true,
  username: true,
  displayName: true,
  avatarUrl: true,
} satisfies Prisma.UserSelect;

function readPage(request: express.Request) {
  const page = Number(request.query.page ?? 1);
  const pageSize = Number(request.query.pageSize ?? 20);
  if (!Number.isInteger(page) || page < 1 || !Number.isInteger(pageSize) || pageSize < 1 || pageSize > 50) {
    return { ok: false as const, error: "Page and pageSize must be positive integers; pageSize cannot exceed 50." };
  }
  return { ok: true as const, page, pageSize, skip: (page - 1) * pageSize };
}

type PublicUser = Prisma.UserGetPayload<{ include: { profile: true } }>;
type PublicUserResult =
  | { ok: false; error: string; status: 403 | 404 }
  | { ok: true; user: PublicUser };

async function findPublicUser(username: string): Promise<PublicUserResult> {
  const user = await prisma.user.findUnique({
    where: { username: username.trim().toLowerCase() },
    include: { profile: true },
  });
  if (!user) return { ok: false, error: "Profile not found.", status: 404 };
  if (user.profile?.isPrivate) return { ok: false, error: "This profile is private.", status: 403 };
  return { ok: true, user };
}

async function getRelationship(viewerId: string, targetId: string) {
  const [followers, following, relation] = await Promise.all([
    prisma.follow.count({ where: { followingId: targetId } }),
    prisma.follow.count({ where: { followerId: targetId } }),
    prisma.follow.findUnique({
      where: { followerId_followingId: { followerId: viewerId, followingId: targetId } },
      select: { followerId: true },
    }),
  ]);
  return { followers, following, isFollowing: relation !== null };
}

app.get("/api/users/:username/relationship", requireAuth, asyncHandler(async (request, response) => {
  const result = await findPublicUser(String(request.params.username));
  if (!result.ok) return response.status(result.status).json({ error: result.error });
  return response.json(await getRelationship(response.locals.user.id, result.user.id));
}));

app.post("/api/users/:username/follow", requireAuth, asyncHandler(async (request, response) => {
  const result = await findPublicUser(String(request.params.username));
  if (!result.ok) return response.status(result.status).json({ error: result.error });
  const followerId = response.locals.user.id as string;
  if (result.user.id === followerId) return response.status(400).json({ error: "You cannot follow yourself." });

  await prisma.follow.upsert({
    where: { followerId_followingId: { followerId, followingId: result.user.id } },
    create: { followerId, followingId: result.user.id },
    update: {},
  });
  return response.json(await getRelationship(followerId, result.user.id));
}));

app.delete("/api/users/:username/follow", requireAuth, asyncHandler(async (request, response) => {
  const result = await findPublicUser(String(request.params.username));
  if (!result.ok) return response.status(result.status).json({ error: result.error });
  const followerId = response.locals.user.id as string;
  if (result.user.id === followerId) return response.status(400).json({ error: "You cannot unfollow yourself." });

  await prisma.follow.deleteMany({ where: { followerId, followingId: result.user.id } });
  return response.json(await getRelationship(followerId, result.user.id));
}));

app.get("/api/users/:username/followers", requireAuth, asyncHandler(async (request, response) => {
  const result = await findPublicUser(String(request.params.username));
  if (!result.ok) return response.status(result.status).json({ error: result.error });
  const pagination = readPage(request);
  if (!pagination.ok) return response.status(400).json({ error: pagination.error });

  const where: Prisma.FollowWhereInput = {
    followingId: result.user.id,
    follower: { OR: [{ profile: null }, { profile: { is: { isPrivate: false } } }] },
  };
  const [total, follows] = await Promise.all([
    prisma.follow.count({ where }),
    prisma.follow.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: pagination.skip,
      take: pagination.pageSize,
      select: { follower: { select: socialUserSelect } },
    }),
  ]);
  return response.json({
    users: follows.map(({ follower }) => follower),
    page: pagination.page,
    pageSize: pagination.pageSize,
    total,
  });
}));

app.get("/api/users/:username/following", requireAuth, asyncHandler(async (request, response) => {
  const result = await findPublicUser(String(request.params.username));
  if (!result.ok) return response.status(result.status).json({ error: result.error });
  const pagination = readPage(request);
  if (!pagination.ok) return response.status(400).json({ error: pagination.error });

  const where: Prisma.FollowWhereInput = {
    followerId: result.user.id,
    following: { OR: [{ profile: null }, { profile: { is: { isPrivate: false } } }] },
  };
  const [total, follows] = await Promise.all([
    prisma.follow.count({ where }),
    prisma.follow.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: pagination.skip,
      take: pagination.pageSize,
      select: { following: { select: socialUserSelect } },
    }),
  ]);
  return response.json({
    users: follows.map(({ following }) => following),
    page: pagination.page,
    pageSize: pagination.pageSize,
    total,
  });
}));

const postInclude = {
  author: { select: socialUserSelect },
  _count: { select: { comments: true } },
} satisfies Prisma.PostInclude;

app.get("/api/posts/following", requireAuth, asyncHandler(async (request, response) => {
  const pagination = readPage(request);
  if (!pagination.ok) return response.status(400).json({ error: pagination.error });
  const viewerId = response.locals.user.id as string;
  const follows = await prisma.follow.findMany({
    where: {
      followerId: viewerId,
      following: { OR: [{ profile: null }, { profile: { is: { isPrivate: false } } }] },
    },
    select: { followingId: true },
  });
  const authorIds = [viewerId, ...follows.map(({ followingId }) => followingId)];
  const where: Prisma.PostWhereInput = { authorId: { in: authorIds } };
  const [total, posts] = await Promise.all([
    prisma.post.count({ where }),
    prisma.post.findMany({
      where,
      include: postInclude,
      orderBy: { createdAt: "desc" },
      skip: pagination.skip,
      take: pagination.pageSize,
    }),
  ]);
  return response.json({ posts, page: pagination.page, pageSize: pagination.pageSize, total });
}));

app.get("/api/users/:username/posts", requireAuth, asyncHandler(async (request, response) => {
  const result = await findPublicUser(String(request.params.username));
  if (!result.ok) return response.status(result.status).json({ error: result.error });
  const pagination = readPage(request);
  if (!pagination.ok) return response.status(400).json({ error: pagination.error });

  const where = { authorId: result.user.id };
  const [total, posts] = await Promise.all([
    prisma.post.count({ where }),
    prisma.post.findMany({
      where,
      include: postInclude,
      orderBy: { createdAt: "desc" },
      skip: pagination.skip,
      take: pagination.pageSize,
    }),
  ]);
  return response.json({ posts, page: pagination.page, pageSize: pagination.pageSize, total });
}));

app.post("/api/posts", requireAuth, asyncHandler(async (request, response) => {
  if (!isJsonObject(request.body)) return response.status(400).json({ error: "Request body must be a JSON object." });
  const { content } = request.body;
  if (typeof content !== "string" || !content.trim() || content.trim().length > 1000) {
    return response.status(400).json({ error: "Post content must contain 1–1000 characters." });
  }
  const post = await prisma.post.create({
    data: { authorId: response.locals.user.id, content: content.trim() },
    include: postInclude,
  });
  return response.status(201).json({ post });
}));

app.delete("/api/posts/:postId", requireAuth, asyncHandler(async (request, response) => {
  const deleted = await prisma.post.deleteMany({
    where: { id: String(request.params.postId), authorId: response.locals.user.id },
  });
  if (!deleted.count) return response.status(404).json({ error: "Post not found." });
  return response.status(204).end();
}));

app.get("/api/posts/:postId/comments", requireAuth, asyncHandler(async (request, response) => {
  const post = await prisma.post.findUnique({
    where: { id: String(request.params.postId) },
    select: { authorId: true, author: { select: { profile: { select: { isPrivate: true } } } } },
  });
  if (!post || (post.author.profile?.isPrivate && post.authorId !== response.locals.user.id)) {
    return response.status(404).json({ error: "Post not found." });
  }
  const pagination = readPage(request);
  if (!pagination.ok) return response.status(400).json({ error: pagination.error });
  const where = { postId: String(request.params.postId) };
  const [total, comments] = await Promise.all([
    prisma.comment.count({ where }),
    prisma.comment.findMany({
      where,
      orderBy: { createdAt: "asc" },
      skip: pagination.skip,
      take: pagination.pageSize,
      include: { author: { select: socialUserSelect } },
    }),
  ]);
  return response.json({ comments, page: pagination.page, pageSize: pagination.pageSize, total });
}));

app.post("/api/posts/:postId/comments", requireAuth, asyncHandler(async (request, response) => {
  if (!isJsonObject(request.body)) return response.status(400).json({ error: "Request body must be a JSON object." });
  const { content } = request.body;
  if (typeof content !== "string" || !content.trim() || content.trim().length > 500) {
    return response.status(400).json({ error: "Comment content must contain 1–500 characters." });
  }
  const post = await prisma.post.findUnique({
    where: { id: String(request.params.postId) },
    select: { authorId: true, author: { select: { profile: { select: { isPrivate: true } } } } },
  });
  if (!post || (post.author.profile?.isPrivate && post.authorId !== response.locals.user.id)) {
    return response.status(404).json({ error: "Post not found." });
  }
  const comment = await prisma.comment.create({
    data: {
      postId: String(request.params.postId),
      authorId: response.locals.user.id,
      content: content.trim(),
    },
    include: { author: { select: socialUserSelect } },
  });
  return response.status(201).json({ comment });
}));

app.delete("/api/posts/:postId/comments/:commentId", requireAuth, asyncHandler(async (request, response) => {
  const deleted = await prisma.comment.deleteMany({
    where: {
      id: String(request.params.commentId),
      postId: String(request.params.postId),
      OR: [
        { authorId: response.locals.user.id },
        { post: { authorId: response.locals.user.id } },
      ],
    },
  });
  if (!deleted.count) return response.status(404).json({ error: "Comment not found." });
  return response.status(204).end();
}));

app.get("/api/users/:username/guestbook", requireAuth, asyncHandler(async (request, response) => {
  const result = await findPublicUser(String(request.params.username));
  if (!result.ok) return response.status(result.status).json({ error: result.error });
  if (!result.user.profile) return response.json({ entries: [] });
  const pagination = readPage(request);
  if (!pagination.ok) return response.status(400).json({ error: pagination.error });
  const where = { profileId: result.user.profile.id };
  const [total, entries] = await Promise.all([
    prisma.guestbookEntry.count({ where }),
    prisma.guestbookEntry.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: pagination.skip,
      take: pagination.pageSize,
      include: { author: { select: socialUserSelect } },
    }),
  ]);
  return response.json({ entries, page: pagination.page, pageSize: pagination.pageSize, total });
}));

app.post("/api/users/:username/guestbook", requireAuth, asyncHandler(async (request, response) => {
  if (!isJsonObject(request.body)) return response.status(400).json({ error: "Request body must be a JSON object." });
  const { content } = request.body;
  if (typeof content !== "string" || !content.trim() || content.trim().length > 500) {
    return response.status(400).json({ error: "Guestbook entry must contain 1–500 characters." });
  }
  const result = await findPublicUser(String(request.params.username));
  if (!result.ok) return response.status(result.status).json({ error: result.error });
  const authorId = response.locals.user.id as string;
  if (result.user.id === authorId) return response.status(400).json({ error: "You cannot sign your own guestbook." });
  if (!result.user.profile) return response.status(404).json({ error: "Profile not found." });

  const entry = await prisma.guestbookEntry.create({
    data: { profileId: result.user.profile.id, authorId, content: content.trim() },
    include: { author: { select: socialUserSelect } },
  });
  return response.status(201).json({ entry });
}));

app.delete("/api/guestbook/:entryId", requireAuth, asyncHandler(async (request, response) => {
  const viewerId = response.locals.user.id as string;
  const deleted = await prisma.guestbookEntry.deleteMany({
    where: {
      id: String(request.params.entryId),
      OR: [
        { authorId: viewerId },
        { profile: { userId: viewerId } },
      ],
    },
  });
  if (!deleted.count) return response.status(404).json({ error: "Guestbook entry not found." });
  return response.status(204).end();
}));

app.get("/api/users/:username/profile", asyncHandler(async (request, response) => {
  const username = String(request.params.username).trim().toLowerCase();
  const user = await prisma.user.findUnique({
    where: { username },
    include: {
      profile: { include: { blocks: { orderBy: { position: "asc" } } } },
      interests: { include: { interest: true } },
    },
  });
  if (!user) return response.status(404).json({ error: "Profile not found." });
  if (user.profile?.isPrivate) return response.status(403).json({ error: "This profile is private." });

  response.json({
    user: publicProfileUser(user),
    profile: user.profile ?? { theme: {}, isPrivate: false, blocks: [] },
    interests: user.interests.map(({ interest }) => ({ id: interest.id, name: interest.name, slug: interest.slug })),
  });
}));

app.use((error: unknown, _request: express.Request, response: express.Response, _next: express.NextFunction) => {
  if (error instanceof Prisma.PrismaClientValidationError) {
    return response.status(400).json({ error: "The request contains invalid data." });
  }
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2002") return response.status(409).json({ error: "A record with these values already exists." });
    if (error.code === "P2025") return response.status(404).json({ error: "The requested record was not found." });
    if (error.code === "P2003") return response.status(400).json({ error: "The request references an invalid record." });
    return response.status(503).json({ error: "Database is unavailable. Start PostgreSQL and try again." });
  }
  if (
    error instanceof Prisma.PrismaClientInitializationError ||
    error instanceof Prisma.PrismaClientUnknownRequestError
  ) {
    return response.status(503).json({ error: "Database is unavailable. Start PostgreSQL and try again." });
  }
  if (typeof error === "object" && error !== null && "status" in error && typeof error.status === "number") {
    if (error.status === 413) return response.status(413).json({ error: "Request body is too large." });
    if (error.status === 400) return response.status(400).json({ error: "Invalid JSON request body." });
  }
  console.error("Unhandled API error", error);
  return response.status(500).json({ error: "Internal server error." });
});

new SocketServer(httpServer, {
  cors: { origin: corsOrigin, credentials: true },
});

httpServer.listen(port, "0.0.0.0", () => {
  console.log(`Inkrp API listening on http://localhost:${port}`);
});
