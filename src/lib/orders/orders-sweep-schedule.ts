import { prisma } from "@/lib/prisma";
import { sweepOrders } from "@/lib/orders/delivery-sweep";

/**
 * Η σάρωση παραγγελιών, μέσα στον server.
 *
 * ── Γιατί προστέθηκε ──────────────────────────────────────────────────────
 *
 * Ο κώδικας της σάρωσης (`delivery-sweep.ts`) και το route χειροκίνητης
 * εκτέλεσης (`/api/cron/orders`) υπήρχαν· ΤΙΠΟΤΑ δεν τα καλούσε. Η ACS δεν
 * έχει webhook παράδοσης — ρωτάμε εμείς — οπότε καμία παραγγελία δεν γινόταν
 * ποτέ DELIVERED: 61 παραγγελίες έμεναν SHIPPED, η παλαιότερη από τις
 * 14/11/2026, με δέματα που η ACS είχε παραδώσει εβδομάδες πριν. Κανένα email
 * παράδοσης, καμία αίτηση αξιολόγησης, και ο ιχνηλάτης του πελάτη σβηστός στο
 * τελευταίο βήμα.
 *
 * Ίδιο μοτίβο με `payment-sweep-schedule.ts` και `request-sweep-schedule.ts`:
 * ταξιδεύει με τον κώδικα, κάθε αντίγραφο οπλίζει χρονιστή, και η διεκδίκηση
 * στη βάση αφήνει ένα μόνο να τρέξει τον γύρο.
 *
 *   ORDERS_SWEEP_ENABLED       on | off. Χωρίς τιμή: μόνο σε production.
 *   ORDERS_SWEEP_INTERVAL_MIN  λεπτά ανά γύρο, προεπιλογή 30, εύρος 5–120.
 */

const GLOBAL_KEY = Symbol.for("kolleris.ordersSweepSchedule");
type ScheduleHandle = { timer: ReturnType<typeof setTimeout> | null };
type GlobalWithSchedule = typeof globalThis & { [GLOBAL_KEY]?: ScheduleHandle };

export type OrdersSweepConfig = { enabled: true; intervalMin: number } | { enabled: false; reason: string };

export function ordersSweepConfig(env: Record<string, string | undefined> = process.env): OrdersSweepConfig {
  const raw = env.ORDERS_SWEEP_ENABLED?.trim().toLowerCase();
  const off = raw === "off" || raw === "0" || raw === "false" || raw === "no";
  const on = raw === "on" || raw === "1" || raw === "true" || raw === "yes";
  if (off) return { enabled: false, reason: "ORDERS_SWEEP_ENABLED=off" };
  if (!on && env.NODE_ENV !== "production") {
    return { enabled: false, reason: "not production (set ORDERS_SWEEP_ENABLED=on to run it)" };
  }
  const parsed = Number(env.ORDERS_SWEEP_INTERVAL_MIN);
  const intervalMin =
    Number.isFinite(parsed) && env.ORDERS_SWEEP_INTERVAL_MIN?.trim()
      ? Math.min(120, Math.max(5, Math.round(parsed)))
      : 30;
  return { enabled: true, intervalMin };
}

/**
 * Ένας γύρος ανά διάστημα, όσα αντίγραφα κι αν χτυπούν την ώρα.
 *
 * Η απόφαση παίρνεται στη βάση και όχι σε σημαία μέσα σε μία διεργασία: το
 * `UPDATE` είναι ατομικό και επιστρέφει γραμμή μόνο σε ένα αντίγραφο· τα
 * υπόλοιπα βλέπουν μηδέν γραμμές και παραλείπουν τον γύρο. Το ρολόι είναι της
 * βάσης, σε UTC: οι στήλες είναι `timestamp` χωρίς ζώνη και το Prisma γράφει
 * UTC, οπότε ένα γυμνό `now()` (Europe/Athens) θα έβγαζε κάθε σύγκριση λάθος
 * κατά ώρες.
 *
 * Η γραμμή φαίνεται και στο /admin/sync, όπως των άλλων σαρώσεων.
 */
const CHANNEL = "orders-sweep";

async function claimRound(minGapMs: number): Promise<boolean> {
  /* Η γραμμή πρέπει να υπάρχει για να την ενημερώσει το UPDATE. Δύο αντίγραφα
     που ξεκινούν μαζί μπορούν να τη φτιάξουν ταυτόχρονα — ο δεύτερος σκοντάφτει
     στο unique channel, και η γραμμή υπάρχει έτσι κι αλλιώς. */
  try {
    await prisma.syncState.upsert({ where: { channel: CHANNEL }, create: { channel: CHANNEL }, update: {} });
  } catch {
    // Τη δημιούργησε άλλο αντίγραφο την ίδια στιγμή.
  }

  const rows = await prisma.$queryRaw<Array<{ id: string }>>`
    UPDATE sync_state
       SET "lastRunAt" = (now() AT TIME ZONE 'UTC'),
           "lastStatus" = 'RUNNING',
           "updatedAt" = (now() AT TIME ZONE 'UTC')
     WHERE channel = ${CHANNEL}
       AND ("lastRunAt" IS NULL
            OR "lastRunAt" <= (now() AT TIME ZONE 'UTC') - make_interval(secs => ${Math.max(0, minGapMs) / 1000}))
    RETURNING id`;
  return rows.length === 1;
}

/** Πώς τελείωσε ο γύρος, για την οθόνη παρακολούθησης. */
async function finishRound(ok: boolean): Promise<void> {
  await prisma.syncState.update({
    where: { channel: CHANNEL },
    data: ok ? { lastStatus: "SUCCESS", lastSuccessAt: new Date() } : { lastStatus: "FAILED" },
  });
}

/**
 * Ένας γύρος. Η διεκδίκηση πρώτα: η σάρωση στέλνει email σε πελάτες, και δύο
 * αντίγραφα που τρέχουν μαζί στέλνουν το ίδιο email δύο φορές.
 */
export async function runScheduledOrdersSweep(intervalMin: number): Promise<void> {
  try {
    /* Μισό λεπτό λιγότερο: ο χρονιστής πέφτει οπουδήποτε μέσα στο λεπτό του,
       και ένα κενό ακριβώς `intervalMin` θα έχανε κάθε δεύτερο γύρο. */
    if (!(await claimRound(intervalMin * 60_000 - 30_000))) return;
    let ok = false;
    try {
      const report = await sweepOrders();
      ok = report.errors.length === 0;
      if (report.errors.length > 0) {
        console.error(`[orders-sweep] ${report.errors.length} σφάλματα`, report.errors);
      }
      console.log(
        `[orders-sweep] παραστατικά ${report.documentsIssued} · ελέγχθηκαν ${report.checked} · ` +
          `παραδόθηκαν ${report.delivered} · αιτήσεις αξιολόγησης ${report.reviewsRequested}`,
      );
    } finally {
      await finishRound(ok).catch(() => {});
    }
  } catch (error) {
    // Ποτέ δεν ξαναπετιέται: ένα unhandled rejection από χρονιστή ρίχνει τον server.
    console.error("[orders-sweep] failed:", error instanceof Error ? error.message : String(error));
  }
}

export function startOrdersSweepSchedule(
  deps: {
    env?: Record<string, string | undefined>;
    random?: () => number;
    run?: (intervalMin: number) => Promise<void>;
  } = {},
): { started: boolean; reason?: string } {
  const env = deps.env ?? process.env;
  if (env.NEXT_PHASE === "phase-production-build") return { started: false, reason: "build" };

  const g = globalThis as GlobalWithSchedule;
  if (g[GLOBAL_KEY]) return { started: false, reason: "already started" };

  const config = ordersSweepConfig(env);
  if (!config.enabled) {
    console.log(`[orders-sweep] not started: ${config.reason}`);
    return { started: false, reason: config.reason };
  }

  const random = deps.random ?? Math.random;
  const run = deps.run ?? ((min: number) => runScheduledOrdersSweep(min));
  const intervalMs = config.intervalMin * 60_000;
  const handle: ScheduleHandle = { timer: null };
  g[GLOBAL_KEY] = handle;

  const schedule = (delay: number) => {
    handle.timer = setTimeout(() => {
      void run(config.intervalMin)
        .catch((error) => console.error("[orders-sweep] tick failed:", error))
        .finally(() => schedule(Math.round(intervalMs * (0.9 + random() * 0.2))));
    }, delay);
    handle.timer.unref?.();
  };
  schedule(120_000 + Math.round(random() * 120_000));

  console.log(`[orders-sweep] started: every ~${config.intervalMin} min`);
  return { started: true };
}

/** Για τα tests. */
export function stopOrdersSweepSchedule(): void {
  const g = globalThis as GlobalWithSchedule;
  const handle = g[GLOBAL_KEY];
  if (handle?.timer) clearTimeout(handle.timer);
  delete g[GLOBAL_KEY];
}
