/**
 * Μία φορά: οι παραγγελίες που η ACS είχε παραδώσει ενώ κανείς δεν τη ρωτούσε.
 *
 * ── Γιατί χρειάστηκε ──────────────────────────────────────────────────────
 *
 * Η σάρωση (`src/lib/orders/delivery-sweep.ts`) υπήρχε αλλά ΤΙΠΟΤΑ δεν την
 * καλούσε (διορθώθηκε στο `orders-sweep-schedule.ts`). Στις 12/12/2026 είχαν
 * μείνει 61 παραγγελίες SHIPPED, 49 από αυτές παραδομένες κατά την ACS, η
 * παλαιότερη από τις 14/9. Αν τις έπιανε η σάρωση, θα έστελνε 49 email
 * «παραδόθηκε» και 49 αιτήσεις αξιολόγησης για δέματα έως τριών μηνών.
 *
 * Αυτό το script τις τακτοποιεί ΣΙΩΠΗΛΑ: κατάσταση DELIVERED με την πραγματική
 * ημερομηνία της ACS, και `reviewRequestedAt` σφραγισμένο ώστε η σάρωση να μη
 * ζητήσει αξιολόγηση για παλιό δέμα. Από εκεί και πέρα μόνο οι νέες
 * παραγγελίες ειδοποιούνται, κανονικά.
 *
 * Οι επιστροφές στον αποστολέα ΔΕΝ αγγίζονται: μένουν SHIPPED για άνθρωπο,
 * όπως ορίζει η σάρωση.
 *
 *   npm run backfill:acs            # δείχνει τι θα κάνει, δεν γράφει
 *   npm run backfill:acs -- --write # γράφει
 */

import { prisma } from "../src/lib/prisma";

const WRITE = process.argv.includes("--write");

const BASE = process.env.HDCTOOL_BASE_URL ?? "https://hdctool.wwa.gr";
const KEY = process.env.HDCTOOL_API_KEY;

type Summary = {
  delivered: boolean;
  returned: boolean;
  shipmentStatus: number | null;
  deliveryDate: string | null;
  deliveryInfo: string | null;
} | null;

async function trackingSummary(voucherNo: string): Promise<Summary> {
  const res = await fetch(`${BASE}/api/public/courier/operations`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${KEY}` },
    body: JSON.stringify({ op: "trackingSummary", voucherNo }),
  });
  const json = (await res.json()) as { success?: boolean; error?: string; summary?: Summary };
  if (!json.success) throw new Error(json.error ?? `HTTP ${res.status}`);
  return json.summary ?? null;
}

async function main(): Promise<void> {
  if (!KEY) throw new Error("HDCTOOL_API_KEY λείπει — τρέξε με --env-file=.env");

  const orders = await prisma.order.findMany({
    where: { status: "SHIPPED", acsVoucherNo: { not: null }, deliveredAt: null },
    select: { id: true, orderNumber: true, acsVoucherNo: true },
    orderBy: { shippedAt: "asc" },
  });
  console.log(`${orders.length} παραγγελίες SHIPPED με αποστολικό${WRITE ? "" : " (δοκιμή — δεν γράφεται τίποτα)"}`);

  let delivered = 0;
  let returned = 0;
  let pending = 0;

  for (const order of orders) {
    let summary: Summary;
    try {
      summary = await trackingSummary(order.acsVoucherNo!);
    } catch (error) {
      console.warn(`  ! ${order.orderNumber}: ${error instanceof Error ? error.message : String(error)}`);
      continue;
    }

    if (!summary || !summary.delivered || summary.returned) {
      if (summary?.returned) {
        returned += 1;
        console.log(`  ↩ ${order.orderNumber}: επιστροφή στον αποστολέα — μένει SHIPPED για άνθρωπο`);
      } else {
        pending += 1;
      }
      continue;
    }

    /* Η ημερομηνία της ACS — οι επτά ημέρες της αξιολόγησης μετρούν από την
       παράδοση, όχι από τη στιγμή που τυχαία το διαπιστώσαμε. */
    const parsed = summary.deliveryDate ? new Date(summary.deliveryDate) : null;
    const deliveredAt =
      parsed && !Number.isNaN(parsed.getTime()) && parsed.getTime() <= Date.now() ? parsed : new Date();

    delivered += 1;
    console.log(`  ✓ ${order.orderNumber} (${order.acsVoucherNo}) → DELIVERED ${deliveredAt.toISOString().slice(0, 10)}`);
    if (!WRITE) continue;

    await prisma.order.update({
      where: { id: order.id },
      data: {
        status: "DELIVERED",
        deliveredAt,
        /* Σφραγίδα χωρίς email: η αξιολόγηση ζητιέται για πρόσφατη αγορά, όχι
           για δέμα του Σεπτεμβρίου. */
        reviewRequestedAt: new Date(),
        history: {
          create: {
            status: "DELIVERED",
            actor: "acs-backfill",
            note: summary.deliveryInfo?.slice(0, 240) || `ACS ${order.acsVoucherNo}`,
          },
        },
      },
    });
  }

  console.log(
    `\nπαραδομένες ${delivered} · επιστροφές ${returned} · ακόμη σε κίνηση ή ασάρωτες ${pending}` +
      (WRITE ? "" : "\nΤίποτα δεν γράφτηκε. Ξανατρέξε με --write."),
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => void prisma.$disconnect());
