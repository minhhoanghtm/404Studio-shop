import { beforeAll, beforeEach, describe, expect, jest, test } from "@jest/globals";

const aggregate = jest.fn();

jest.unstable_mockModule("../../order.repository.js", () => ({
  default: { aggregate },
}));

let getRevenueOverview;

beforeAll(async () => {
  ({ getRevenueOverview } = await import("../order.query.js"));
});

beforeEach(() => {
  jest.clearAllMocks();
});

describe("order.query getRevenueOverview", () => {
  test("supports week, month, quarter, 90d, and year buckets", async () => {
    aggregate.mockResolvedValue([
      { _id: "2026-10-01", totalRevenue: 24500000, ordersCount: 2 },
      { _id: "2026-10-02", totalRevenue: 12000000, ordersCount: 1 },
    ]);

    for (const type of ["week", "month", "quarter", "90d", "year"]) {
      const rows = await getRevenueOverview(type);
      expect(rows).toEqual([
        { date: "2026-10-01", revenue: 24500000, orders: 2 },
        { date: "2026-10-02", revenue: 12000000, orders: 1 },
      ]);
    }

    expect(aggregate).toHaveBeenCalledTimes(5);
    const quarterPipeline = aggregate.mock.calls[2][0];
    const ninetyDayPipeline = aggregate.mock.calls[3][0];
    expect(quarterPipeline[2].$group._id.$dateToString.format).toBe("%Y-%m-%d");
    expect(ninetyDayPipeline[2].$group._id.$dateToString.format).toBe("%Y-%m-%d");
    const yearPipeline = aggregate.mock.calls[4][0];
    expect(yearPipeline[2].$group._id.$dateToString.format).toBe("%Y-%m");
  });

  test("supports custom startDate and endDate range and selects format by span", async () => {
    aggregate.mockResolvedValue([{ _id: "2026-09", totalRevenue: 50000000, ordersCount: 5 }]);

    const shortCustom = await getRevenueOverview("custom", {
      startDate: "2026-09-01",
      endDate: "2026-09-15",
    });
    expect(shortCustom).toEqual([{ date: "2026-09", revenue: 50000000, orders: 5 }]);
    expect(aggregate.mock.calls[0][0][2].$group._id.$dateToString.format).toBe("%Y-%m-%d");

    await getRevenueOverview("custom", {
      startDate: "2026-01-01",
      endDate: "2026-06-30",
    });
    expect(aggregate.mock.calls[1][0][2].$group._id.$dateToString.format).toBe("%Y-%m");
  });

  test("rejects invalid period types and malformed or inverted custom ranges", async () => {
    await expect(getRevenueOverview("invalid")).rejects.toMatchObject({ statusCode: 400 });
    await expect(getRevenueOverview("custom", {})).rejects.toMatchObject({ statusCode: 400 });
    await expect(
      getRevenueOverview("custom", { startDate: "2026-10-20", endDate: "2026-10-01" }),
    ).rejects.toMatchObject({ statusCode: 400 });
    await expect(
      getRevenueOverview("custom", { startDate: "2023-01-01", endDate: "2026-01-01" }),
    ).rejects.toMatchObject({ statusCode: 400 });
    expect(aggregate).not.toHaveBeenCalled();
  });
});
