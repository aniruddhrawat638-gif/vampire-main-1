import { Db } from "mongodb";
import { INITIAL_PRODUCTS, Product } from "@/lib/catalog";
import { encryptVaultUnits, VaultCredentialUnit } from "@/lib/crypto";

export async function ensureSeedProducts(db: Db): Promise<void> {
  const productsCol = db.collection<Product & { createdAt: string }>("products");
  const vaultsCol = db.collection("credential_vaults");

  const existingCount = await productsCol.countDocuments();
  if (existingCount > 0) return;

  const now = new Date().toISOString();
  const docs = INITIAL_PRODUCTS.map((item) => ({
    ...item,
    status: "published" as const,
    hasEncryptedVault: true,
    createdAt: now,
  }));

  await productsCol.insertMany(docs);

  const vaultDocs = INITIAL_PRODUCTS.map((item) => {
    const count = Math.max(1, Math.min(item.stock, 5));
    const units: VaultCredentialUnit[] = Array.from(
      { length: count },
      (_, idx) => ({
        id: `unit-${idx + 1}`,
        label: `Unit #${String(idx + 1).padStart(2, "0")}`,
        username: `vault_${item.id.replace("-", "_")}_${idx + 1}`,
        password: `VMP-${item.sku.replace("#", "")}-PASS-${idx + 1}`,
        originalEmail: `custody.${item.id}.${idx + 1}@vampiremart.archive`,
        emailPasswordOrPin: item.category === "OTT" ? "4920" : "OGE-PASS-9941",
        backupCodes: "REC-8821-4490 / REC-1102-7731 (Escrow Seed)",
        status: "AVAILABLE",
      })
    );

    return {
      productId: item.id,
      sku: item.sku,
      unitCount: units.length,
      encrypted: encryptVaultUnits(units),
      createdAt: now,
    };
  });

  await vaultsCol.insertMany(vaultDocs);
}
