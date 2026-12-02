import type { FastifyPluginAsync, FastifyReply } from "fastify";
import { z } from "zod";
import { database } from "../database.js";
import { openMediaObject } from "../storage/railway-volume.js";

const listQuerySchema = z.object({
  from: z.string().date().optional(),
  to: z.string().date().optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  offset: z.coerce.number().int().min(0).default(0),
  visitorId: z.string().uuid().optional()
}).refine((value) => !value.from || !value.to || value.from <= value.to, {
  message: "'from' must be earlier than or equal to 'to'"
});

const uuidSchema = z.string().uuid();
const languageSchema = z.enum(["en", "hi", "gu"]).default("en");
const commentIdSchema = z.enum(["1", "2", "3", "4", "5", "6"]);

const predefinedComments = {
  "1": { en: "Har Har Mahadev", hi: "हर हर महादेव", gu: "હર હર મહાદેવ" },
  "2": { en: "Om Namah Shivaya", hi: "ॐ नमः शिवाय", gu: "ૐ નમઃ શિવાય" },
  "3": { en: "Jai Bholenath", hi: "जय भोलेनाथ", gu: "જય ભોળેનાથ" },
  "4": { en: "Jai Mahakal", hi: "जय महाकाल", gu: "જય મહાકાલ" },
  "5": { en: "May Mahadev bless everyone", hi: "महादेव सबका कल्याण करें", gu: "મહાદેવ સૌનું કલ્યાણ કરે" },
  "6": { en: "Jay Shiv Shambhu", hi: "जय शिव शंभू", gu: "જય શિવ શંભુ" }
} as const;

type CommentLanguage = z.infer<typeof languageSchema>;

function safeDispositionFilename(filename: string): string {
  const basename = filename.split(/[\\/]/).pop() || "photo";
  return basename.replace(/[\\r\\n"]/g, "").replace(/[^\\x20-\\x7E]/g, "_").slice(0, 150) || "photo";
}

async function sendPhotoFile(
  reply: FastifyReply,
  storageKey: string,
  mimeType: string,
  filename: string,
  disposition: "inline" | "attachment"
) {
  const file = await openMediaObject(storageKey);
  if (!file) {
    return reply.code(404).send({ error: "Photo file not found" });
  }

  return reply
    .header("Content-Type", mimeType)
    .header("Content-Length", String(file.size))
    .header("Content-Disposition", `${disposition}; filename="${safeDispositionFilename(filename)}"`)
    .header("Cache-Control", "public, max-age=300")
    .header("Cross-Origin-Resource-Policy", "cross-origin")
    .header("X-Content-Type-Options", "nosniff")
    .send(file.stream);
}

export const photoRoutes: FastifyPluginAsync = async (app) => {
  app.get("/photos", async (request, reply) => {
    if (!database) {
      return reply.code(503).send({ error: "Database is not configured" });
    }

    const parsed = listQuerySchema.safeParse(request.query);
    if (!parsed.success) {
      return reply.code(400).send({ error: "Invalid query parameters", details: parsed.error.flatten() });
    }

    const { from, to, limit, offset, visitorId } = parsed.data;
    const values: unknown[] = [visitorId ?? null];
    const filters = ["published_at IS NOT NULL"];

    if (from) {
      values.push(from);
      filters.push("published_at >= $" + values.length + "::date");
    }
    if (to) {
      values.push(to);
      filters.push("published_at < ($" + values.length + "::date + INTERVAL '1 day')");
    }

    values.push(limit, offset);
    const limitIndex = values.length - 1;
    const offsetIndex = values.length;
    const sql = "SELECT id, storage_key, media_url, original_filename, mime_type, file_size_bytes, caption, taken_at, published_at, " +
      "(SELECT COUNT(*)::int FROM photo_likes WHERE photo_id = photos.id) AS like_count, " +
      "(SELECT COUNT(*)::int FROM photo_comments WHERE photo_id = photos.id) AS comment_count, " +
      "CASE WHEN $1::uuid IS NULL THEN false ELSE EXISTS (SELECT 1 FROM photo_likes WHERE photo_id = photos.id AND visitor_id = $1::uuid) END AS liked_by_visitor " +
      "FROM photos WHERE " + filters.join(" AND ") +
      " ORDER BY published_at DESC, id DESC LIMIT $" + limitIndex + " OFFSET $" + offsetIndex;
    const result = await database.query(sql, values);

    const data = result.rows.map((photo) => {
      const { storage_key: storageKey, media_url: existingMediaUrl, original_filename: _originalFilename, ...publicPhoto } = photo;
      return {
        ...publicPhoto,
        media_url: storageKey
          ? `${request.protocol}://${request.hostname}/api/v1/photos/${photo.id}/media`
          : existingMediaUrl
      };
    });

    return { data, pagination: { limit, offset, returned: result.rowCount ?? 0 } };
  });

  app.get<{ Params: { photoId: string } }>("/photos/:photoId/media", async (request, reply) => {
    if (!database) {
      return reply.code(503).send({ error: "Database is not configured" });
    }

    const photoId = uuidSchema.safeParse(request.params.photoId);
    if (!photoId.success) {
      return reply.code(400).send({ error: "A valid photoId UUID is required" });
    }

    const result = await database.query(
      "SELECT storage_key, original_filename, mime_type FROM photos WHERE id = $1 AND published_at IS NOT NULL",
      [photoId.data]
    );
    const photo = result.rows[0] as { storage_key: string | null; original_filename: string | null; mime_type: string | null } | undefined;
    if (!photo || !photo.storage_key) {
      return reply.code(404).send({ error: "Photo not found" });
    }

    return sendPhotoFile(reply, photo.storage_key, photo.mime_type || "application/octet-stream", photo.original_filename || "photo", "inline");
  });

  app.get<{ Params: { photoId: string } }>("/photos/:photoId/download", async (request, reply) => {
    if (!database) {
      return reply.code(503).send({ error: "Database is not configured" });
    }

    const photoId = uuidSchema.safeParse(request.params.photoId);
    if (!photoId.success) {
      return reply.code(400).send({ error: "A valid photoId UUID is required" });
    }

    const result = await database.query(
      "SELECT storage_key, original_filename, mime_type FROM photos WHERE id = $1 AND published_at IS NOT NULL",
      [photoId.data]
    );
    const photo = result.rows[0] as { storage_key: string | null; original_filename: string | null; mime_type: string | null } | undefined;
    if (!photo || !photo.storage_key) {
      return reply.code(404).send({ error: "Photo not found" });
    }

    return sendPhotoFile(reply, photo.storage_key, photo.mime_type || "application/octet-stream", photo.original_filename || "photo", "attachment");
  });

  app.post<{ Params: { photoId: string } }>("/photos/:photoId/likes", async (request, reply) => {
    if (!database) {
      return reply.code(503).send({ error: "Database is not configured" });
    }

    const photoId = uuidSchema.safeParse(request.params.photoId);
    const body = z.object({ visitorId: uuidSchema }).safeParse(request.body);
    if (!photoId.success || !body.success) {
      return reply.code(400).send({ error: "A valid photoId and visitorId UUID are required" });
    }

    const photo = await database.query(
      "SELECT id FROM photos WHERE id = $1 AND published_at IS NOT NULL",
      [photoId.data]
    );
    if (photo.rowCount === 0) {
      return reply.code(404).send({ error: "Photo not found" });
    }

    await database.query(
      "INSERT INTO photo_likes (photo_id, visitor_id) VALUES ($1, $2) ON CONFLICT (photo_id, visitor_id) DO NOTHING",
      [photoId.data, body.data.visitorId]
    );
    const count = await database.query(
      "SELECT COUNT(*)::int AS count FROM photo_likes WHERE photo_id = $1",
      [photoId.data]
    );

    return reply.code(200).send({ liked: true, likeCount: count.rows[0]?.count ?? 0 });
  });

  app.delete<{ Params: { photoId: string } }>("/photos/:photoId/likes", async (request, reply) => {
    if (!database) {
      return reply.code(503).send({ error: "Database is not configured" });
    }

    const photoId = uuidSchema.safeParse(request.params.photoId);
    const body = z.object({ visitorId: uuidSchema }).safeParse(request.body);
    if (!photoId.success || !body.success) {
      return reply.code(400).send({ error: "A valid photoId and visitorId UUID are required" });
    }

    await database.query("DELETE FROM photo_likes WHERE photo_id = $1 AND visitor_id = $2", [photoId.data, body.data.visitorId]);
    const count = await database.query("SELECT COUNT(*)::int AS count FROM photo_likes WHERE photo_id = $1", [photoId.data]);
    return reply.code(200).send({ liked: false, likeCount: count.rows[0]?.count ?? 0 });
  });

  app.get<{ Params: { photoId: string }; Querystring: { visitorId?: string; language?: string } }>(
    "/photos/:photoId/comments",
    async (request, reply) => {
      if (!database) {
        return reply.code(503).send({ error: "Database is not configured" });
      }

      const photoId = uuidSchema.safeParse(request.params.photoId);
      const visitor = request.query.visitorId === undefined ? undefined : uuidSchema.safeParse(request.query.visitorId);
      const language = languageSchema.safeParse(request.query.language ?? "en");
      if (!photoId.success || (visitor && !visitor.success) || !language.success) {
        return reply.code(400).send({ error: "Invalid photoId, visitorId, or language" });
      }

      const photo = await database.query("SELECT id FROM photos WHERE id = $1 AND published_at IS NOT NULL", [photoId.data]);
      if (photo.rowCount === 0) {
        return reply.code(404).send({ error: "Photo not found" });
      }

      const result = await database.query(
        "SELECT id, body, created_at, visitor_id FROM photo_comments WHERE photo_id = $1 ORDER BY created_at DESC LIMIT 100",
        [photoId.data]
      );
      const data = result.rows.map((row) => {
        const match = /^predefined:([1-6])$/.exec(String(row.body));
        const commentId = match?.[1] as keyof typeof predefinedComments | undefined;
        const body = commentId ? predefinedComments[commentId][language.data as CommentLanguage] : String(row.body);
        return {
          id: row.id,
          commentId: commentId ?? null,
          body,
          created_at: row.created_at,
          ownedByVisitor: Boolean(visitor?.success && row.visitor_id === visitor.data)
        };
      });
      return { data };
    }
  );

  app.post<{ Params: { photoId: string } }>(
    "/photos/:photoId/comments",
    { config: { rateLimit: { max: 12, timeWindow: "1 minute" } } },
    async (request, reply) => {
      if (!database) {
        return reply.code(503).send({ error: "Database is not configured" });
      }

      const photoId = uuidSchema.safeParse(request.params.photoId);
      const body = z.object({ visitorId: uuidSchema, commentId: commentIdSchema, language: languageSchema.optional() }).safeParse(request.body);
      if (!photoId.success || !body.success) {
        return reply.code(400).send({ error: "A valid photoId, visitorId, and predefined commentId are required" });
      }

      const photo = await database.query("SELECT id FROM photos WHERE id = $1 AND published_at IS NOT NULL", [photoId.data]);
      if (photo.rowCount === 0) {
        return reply.code(404).send({ error: "Photo not found" });
      }

      const inserted = await database.query(
        "INSERT INTO photo_comments (photo_id, visitor_id, body) VALUES ($1, $2, $3) RETURNING id, created_at",
        [photoId.data, body.data.visitorId, `predefined:${body.data.commentId}`]
      );
      const language: CommentLanguage = body.data.language ?? "en";
      return reply.code(201).send({
        data: {
          id: inserted.rows[0]?.id,
          commentId: body.data.commentId,
          body: predefinedComments[body.data.commentId][language],
          created_at: inserted.rows[0]?.created_at,
          ownedByVisitor: true
        }
      });
    }
  );

  app.delete<{ Params: { photoId: string; commentId: string } }>(
    "/photos/:photoId/comments/:commentId",
    async (request, reply) => {
      if (!database) {
        return reply.code(503).send({ error: "Database is not configured" });
      }

      const photoId = uuidSchema.safeParse(request.params.photoId);
      const commentId = uuidSchema.safeParse(request.params.commentId);
      const body = z.object({ visitorId: uuidSchema }).safeParse(request.body);
      if (!photoId.success || !commentId.success || !body.success) {
        return reply.code(400).send({ error: "A valid photoId, commentId, and visitorId UUID are required" });
      }

      const deleted = await database.query(
        "DELETE FROM photo_comments WHERE id = $1 AND photo_id = $2 AND visitor_id = $3 RETURNING id",
        [commentId.data, photoId.data, body.data.visitorId]
      );
      if (deleted.rowCount === 0) {
        return reply.code(404).send({ error: "Comment not found or it does not belong to this visitor" });
      }
      return reply.code(200).send({ deleted: true });
    }
  );
};
