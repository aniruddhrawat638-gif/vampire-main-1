import { Db, MongoClient, ServerApiVersion } from "mongodb";
import {
  getConfiguredMongoDbName,
  getConfiguredMongoUri,
} from "@/lib/runtime-config";

declare global {
  var __vampireMongoClientPromise: Promise<MongoClient> | undefined;
  var __vampireMongoUri: string | undefined;
}

export function resetMongoClientCache(): void {
  global.__vampireMongoClientPromise = undefined;
  global.__vampireMongoUri = undefined;
}

export async function getMongoClient(overrideUri?: string): Promise<MongoClient> {
  const uri = (overrideUri ?? getConfiguredMongoUri()).trim();
  if (!uri) {
    throw new Error(
      "MongoDB URI is not configured. Open Admin -> Integrations & Email to set it."
    );
  }

  if (overrideUri) {
    const isAtlas =
      uri.startsWith("mongodb+srv://") || uri.includes(".mongodb.net");
    const testClient = new MongoClient(uri, {
      serverSelectionTimeoutMS: 10000,
      connectTimeoutMS: 10000,
      autoSelectFamily: false,
      ...(isAtlas
        ? {
            serverApi: {
              version: ServerApiVersion.v1,
              strict: false,
              deprecationErrors: false,
            },
          }
        : {}),
    });
    return testClient.connect();
  }

  if (
    !global.__vampireMongoClientPromise ||
    global.__vampireMongoUri !== uri
  ) {
    global.__vampireMongoUri = uri;
    const isAtlas =
      uri.startsWith("mongodb+srv://") || uri.includes(".mongodb.net");

    const client = new MongoClient(uri, {
      serverSelectionTimeoutMS: 10000,
      connectTimeoutMS: 10000,
      autoSelectFamily: false,
      ...(isAtlas
        ? {
            serverApi: {
              version: ServerApiVersion.v1,
              strict: false,
              deprecationErrors: false,
            },
          }
        : {}),
    });

    global.__vampireMongoClientPromise = client.connect().catch((err) => {
      global.__vampireMongoClientPromise = undefined;
      global.__vampireMongoUri = undefined;
      throw err;
    });
  }

  return global.__vampireMongoClientPromise;
}

export async function getDatabase(): Promise<Db> {
  const dbName = getConfiguredMongoDbName();
  const client = await getMongoClient();
  return client.db(dbName);
}

export async function getDatabaseIfAvailable(): Promise<{
  db: Db | null;
  error: string | null;
}> {
  try {
    const db = await getDatabase();
    await db.command({ ping: 1 });
    return { db, error: null };
  } catch (err) {
    resetMongoClientCache();
    const message =
      err instanceof Error ? err.message : "Unable to reach MongoDB server";
    return { db: null, error: message };
  }
}

export async function testMongoConnection(
  uri: string,
  dbName: string
): Promise<{ ok: boolean; error?: string }> {
  let client: MongoClient | null = null;
  try {
    client = await getMongoClient(uri);
    await client.db(dbName.trim() || "vampire_mart").command({ ping: 1 });
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "MongoDB connection failed",
    };
  } finally {
    if (client) {
      await client.close().catch(() => {});
    }
  }
}
