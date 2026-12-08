import { jest } from "@jest/globals";

process.env.ACCESS_TOKEN_SECRET = process.env.ACCESS_TOKEN_SECRET || "test-access-secret-1234567890";
process.env.REFRESH_TOKEN_SECRET = process.env.REFRESH_TOKEN_SECRET || "test-refresh-secret-1234567890";

const verifyIdTokenMock = jest.fn();

jest.unstable_mockModule("google-auth-library", () => ({
  default: {
    OAuth2Client: class {
      verifyIdToken(opts) {
        return verifyIdTokenMock(opts);
      }
    },
  },
}));

const userRepositoryMock = {
  findByGoogleId: jest.fn(),
  findByEmail: jest.fn(),
  create: jest.fn(),
};

jest.unstable_mockModule("../../users/user.repository.js", () => ({
  default: userRepositoryMock,
}));

const otpServiceMock = {
  createAndStoreOtp: jest.fn(),
  verifyOtp: jest.fn(),
};

jest.unstable_mockModule("../otp.service.js", () => ({
  default: otpServiceMock,
}));

const addEmailJobMock = jest.fn();
jest.unstable_mockModule("../../../queues/index.js", () => ({
  addEmailJob: addEmailJobMock,
}));

const sendEmailOtpDirectMock = jest.fn();
jest.unstable_mockModule("../../../providers/email.provider.js", () => ({
  sendOTP: sendEmailOtpDirectMock,
}));

const memoryRedis = new Map();
const redisMock = {
  set: jest.fn(async (key, value) => {
    memoryRedis.set(key, value);
    return "OK";
  }),
  get: jest.fn(async (key) => memoryRedis.get(key) ?? null),
  del: jest.fn(async (key) => {
    memoryRedis.delete(key);
    return 1;
  }),
};

jest.unstable_mockModule("../../../configs/redis.js", () => ({
  default: () => redisMock,
  getRedisConnection: () => redisMock,
}));

jest.unstable_mockModule("../refreshToken.model.js", () => ({
  default: {
    create: jest.fn().mockResolvedValue({}),
  },
}));

const { default: authService } = await import("../auth.service.js");

describe("AuthService Google OAuth + OTP Registration", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    memoryRedis.clear();
  });

  test("existing registered user signs in immediately without OTP", async () => {
    verifyIdTokenMock.mockResolvedValue({
      getPayload: () => ({
        email: "existing@gmail.com",
        name: "Existing Patron",
        picture: "https://example.com/avatar.jpg",
        sub: "google-sub-1",
      }),
    });

    const existingUser = {
      _id: "user-123",
      email: "existing@gmail.com",
      fullName: "Existing Patron",
      role: "user",
      status: "active",
      googleId: "google-sub-1",
      avatar: "https://example.com/avatar.jpg",
      avatar_url: "https://example.com/avatar.jpg",
      save: jest.fn(),
    };
    userRepositoryMock.findByGoogleId.mockResolvedValue(existingUser);

    const result = await authService.signInWithGoogle("valid-id-token", "127.0.0.1", "Jest");

    expect(result.requiresOtp).toBeUndefined();
    expect(result.accessToken).toBeTruthy();
    expect(result.refreshToken).toBeTruthy();
    expect(result.user.email).toBe("existing@gmail.com");
    expect(otpServiceMock.createAndStoreOtp).not.toHaveBeenCalled();
    expect(addEmailJobMock).not.toHaveBeenCalled();
    expect(userRepositoryMock.create).not.toHaveBeenCalled();
  });

  test("unregistered Gmail user does not create user yet and sends OTP to Gmail", async () => {
    verifyIdTokenMock.mockResolvedValue({
      getPayload: () => ({
        email: "NewPatron@gmail.com",
        name: "New Patron",
        picture: "https://example.com/new.jpg",
        sub: "google-sub-new",
      }),
    });

    userRepositoryMock.findByGoogleId.mockResolvedValue(null);
    userRepositoryMock.findByEmail.mockResolvedValue(null);
    otpServiceMock.createAndStoreOtp.mockResolvedValue({
      otp: "654321",
      cooldown: 60,
      ttl: 300,
    });
    addEmailJobMock.mockResolvedValue(undefined);

    const result = await authService.signInWithGoogle("new-user-token", "127.0.0.1", "Jest");

    expect(result.requiresOtp).toBe(true);
    expect(result.email).toBe("newpatron@gmail.com");
    expect(result.cooldown).toBe(60);
    expect(userRepositoryMock.create).not.toHaveBeenCalled();
    expect(otpServiceMock.createAndStoreOtp).toHaveBeenCalledWith(
      "newpatron@gmail.com",
      "google_register",
      "127.0.0.1"
    );
    expect(addEmailJobMock).toHaveBeenCalledWith("newpatron@gmail.com", "654321");
    expect(memoryRedis.has("google:pending:newpatron@gmail.com")).toBe(true);
  });

  test("verifyGoogleRegisterOtp verifies OTP, creates user, and issues auth session", async () => {
    memoryRedis.set(
      "google:pending:newpatron@gmail.com",
      JSON.stringify({
        email: "newpatron@gmail.com",
        fullName: "New Patron",
        avatarUrl: "https://example.com/new.jpg",
        googleId: "google-sub-new",
      })
    );

    otpServiceMock.verifyOtp.mockResolvedValue(true);
    userRepositoryMock.findByGoogleId.mockResolvedValue(null);
    userRepositoryMock.findByEmail.mockResolvedValue(null);
    userRepositoryMock.create.mockResolvedValue({
      _id: "user-new-999",
      email: "newpatron@gmail.com",
      fullName: "New Patron",
      role: "user",
      avatar: "https://example.com/new.jpg",
    });

    const result = await authService.verifyGoogleRegisterOtp(
      "NewPatron@gmail.com",
      "654321",
      "127.0.0.1",
      "Jest"
    );

    expect(otpServiceMock.verifyOtp).toHaveBeenCalledWith(
      "newpatron@gmail.com",
      "google_register",
      "654321"
    );
    expect(userRepositoryMock.create).toHaveBeenCalledWith(
      expect.objectContaining({
        email: "newpatron@gmail.com",
        fullName: "New Patron",
        googleId: "google-sub-new",
        role: "user",
        status: "active",
      })
    );
    expect(result.accessToken).toBeTruthy();
    expect(result.refreshToken).toBeTruthy();
    expect(result.user.id).toBe("user-new-999");
    expect(memoryRedis.has("google:pending:newpatron@gmail.com")).toBe(false);
  });
});
