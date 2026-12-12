import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ordersSweepConfig,
  startOrdersSweepSchedule,
  stopOrdersSweepSchedule,
} from "@/lib/orders/orders-sweep-schedule";

/**
 * Η σάρωση έτρεχε πουθενά: ο κώδικας υπήρχε, κανείς δεν τον καλούσε. Αυτά τα
 * tests κρατούν το ένα πράγμα που μετράει — ότι σε production οπλίζεται.
 */
describe("orders sweep schedule", () => {
  afterEach(() => {
    stopOrdersSweepSchedule();
    vi.useRealTimers();
  });

  it("τρέχει σε production χωρίς ρύθμιση", () => {
    expect(ordersSweepConfig({ NODE_ENV: "production" })).toEqual({ enabled: true, intervalMin: 30 });
  });

  it("δεν τρέχει σε laptop — θα έστελνε email σε αληθινούς πελάτες", () => {
    expect(ordersSweepConfig({ NODE_ENV: "development" }).enabled).toBe(false);
    expect(ordersSweepConfig({ NODE_ENV: "development", ORDERS_SWEEP_ENABLED: "on" }).enabled).toBe(true);
    expect(ordersSweepConfig({ NODE_ENV: "production", ORDERS_SWEEP_ENABLED: "off" }).enabled).toBe(false);
  });

  it("το διάστημα δεν βγαίνει εκτός 5–120 λεπτών", () => {
    const of = (v: string) => ordersSweepConfig({ NODE_ENV: "production", ORDERS_SWEEP_INTERVAL_MIN: v });
    expect(of("1")).toEqual({ enabled: true, intervalMin: 5 });
    expect(of("600")).toEqual({ enabled: true, intervalMin: 120 });
    expect(of("45")).toEqual({ enabled: true, intervalMin: 45 });
  });

  it("οπλίζει χρονιστή μία φορά και τρέχει τον γύρο", async () => {
    vi.useFakeTimers();
    const run = vi.fn(async () => {});
    const first = startOrdersSweepSchedule({ env: { NODE_ENV: "production" }, random: () => 0, run });
    expect(first.started).toBe(true);
    expect(startOrdersSweepSchedule({ env: { NODE_ENV: "production" }, random: () => 0, run }).started).toBe(false);

    await vi.advanceTimersByTimeAsync(120_000);
    expect(run).toHaveBeenCalledWith(30);
  });
});
