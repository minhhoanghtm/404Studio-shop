import { beforeAll, beforeEach, describe, expect, jest, test } from "@jest/globals";

const mockFindById = jest.fn();

jest.unstable_mockModule("jsonwebtoken", () => ({
  default: { verify: jest.fn() },
}));

jest.unstable_mockModule("../../modules/users/user.model.js", () => ({
  default: { findById: mockFindById },
}));

jest.unstable_mockModule("../../modules/auth/auth.redis.service.js", () => ({
  isAccessValid: jest.fn().mockResolvedValue(true),
}));

let customerOnly;

beforeAll(async () => {
  ({ customerOnly } = await import("../auth.middleware.js"));
});

beforeEach(() => {
  jest.clearAllMocks();
});

const run = async (user) => {
  const req = { user };
  const res = { status: jest.fn().mockReturnThis(), json: jest.fn().mockReturnThis() };
  const next = jest.fn();
  await customerOnly(req, res, next);
  return { res, next };
};

describe("customerOnly middleware", () => {
  test("lets anonymous guests through (guest checkout stays supported)", async () => {
    const { res, next } = await run(undefined);
    expect(next).toHaveBeenCalledTimes(1);
    expect(res.status).not.toHaveBeenCalled();
  });

  test.each(["customer", "user"])("allows the %s role", async (role) => {
    const { res, next } = await run({ userId: "u1", role });
    expect(next).toHaveBeenCalledTimes(1);
    expect(res.status).not.toHaveBeenCalled();
  });

  test.each(["admin", "manager", "staff", "warehouse-custom-role"])(
    "rejects the %s role with 403",
    async (role) => {
      const { res, next } = await run({ userId: "u1", role });
      expect(next).not.toHaveBeenCalled();
      expect(res.status).toHaveBeenCalledWith(403);
      expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ success: false }));
    }
  );

  test("falls back to the database role when the token has none", async () => {
    mockFindById.mockReturnValue({ select: jest.fn().mockResolvedValue({ role: "staff" }) });
    const blocked = await run({ userId: "u2" });
    expect(blocked.next).not.toHaveBeenCalled();
    expect(blocked.res.status).toHaveBeenCalledWith(403);

    mockFindById.mockReturnValue({ select: jest.fn().mockResolvedValue({ role: "customer" }) });
    const allowed = await run({ userId: "u3" });
    expect(allowed.next).toHaveBeenCalledTimes(1);
  });

  test("rejects an authenticated user whose role cannot be resolved", async () => {
    mockFindById.mockReturnValue({ select: jest.fn().mockResolvedValue(null) });
    const { res, next } = await run({ userId: "ghost" });
    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(403);
  });
});
