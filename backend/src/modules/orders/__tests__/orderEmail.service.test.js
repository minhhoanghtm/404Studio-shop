import { jest } from "@jest/globals";

const orderFindOneAndUpdateMock = jest.fn();
const orderItemFindMock = jest.fn();
const userFindByIdMock = jest.fn();
const addOrderThankYouEmailJobMock = jest.fn();
const sendOrderThankYouEmailMock = jest.fn();

jest.unstable_mockModule("../order.model.js", () => ({
  Order: {
    findOneAndUpdate: orderFindOneAndUpdateMock,
  },
  OrderItem: {
    find: orderItemFindMock,
  },
}));

jest.unstable_mockModule("../../users/user.model.js", () => ({
  default: {
    findById: userFindByIdMock,
  },
}));

jest.unstable_mockModule("../../../queues/index.js", () => ({
  addOrderThankYouEmailJob: addOrderThankYouEmailJobMock,
}));

jest.unstable_mockModule("../../../providers/email.provider.js", () => ({
  sendOrderThankYouEmail: sendOrderThankYouEmailMock,
}));

const { sendOrderThankYouEmailForOrder } = await import("../orderEmail.service.js");

describe("orderEmail.service", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test("sends thank-you email for registered user order via queue", async () => {
    const orderId = "65f1a2b3c4d5e6f7a8b9c0d1";
    orderFindOneAndUpdateMock.mockReturnValue({
      lean: jest.fn().mockResolvedValue({
        _id: orderId,
        user_id: "user-1",
        total_price: 1500000,
        payment_method: "cod",
        shipping_address: {
          full_name: "Nguyễn Văn A",
          address_detail: "123 Lê Lợi",
          ward: "Bến Nghé",
          district: "Quận 1",
          city: "TP.HCM",
        },
      }),
    });

    userFindByIdMock.mockReturnValue({
      select: jest.fn().mockReturnValue({
        lean: jest.fn().mockResolvedValue({
          email: "patron@gmail.com",
          fullName: "Nguyễn Văn A",
        }),
      }),
    });

    addOrderThankYouEmailJobMock.mockResolvedValue(undefined);

    const result = await sendOrderThankYouEmailForOrder(
      { _id: orderId },
      {
        items: [{ product_name: "Áo Dài Lụa", quantity: 1, price: 1500000 }],
      }
    );

    expect(result).toEqual({ sent: true, email: "patron@gmail.com" });
    expect(addOrderThankYouEmailJobMock).toHaveBeenCalledWith(
      "patron@gmail.com",
      expect.objectContaining({
        orderId,
        orderCode: "A8B9C0D1",
        customerName: "Nguyễn Văn A",
        totalPrice: 1500000,
        paymentMethod: "cod",
        items: [{ product_name: "Áo Dài Lụa", quantity: 1, price: 1500000 }],
      })
    );
    expect(sendOrderThankYouEmailMock).not.toHaveBeenCalled();
  });

  test("sends thank-you email for guest order using guest_email", async () => {
    const orderId = "65f1a2b3c4d5e6f7a8b9c0d2";
    orderFindOneAndUpdateMock.mockReturnValue({
      lean: jest.fn().mockResolvedValue({
        _id: orderId,
        is_guest: true,
        guest_email: "guest@gmail.com",
        total_price: 2000000,
        payment_method: "vnpay",
        shipping_address: {
          full_name: "Khách Quý",
        },
      }),
    });
    orderItemFindMock.mockReturnValue({
      lean: jest.fn().mockResolvedValue([]),
    });
    addOrderThankYouEmailJobMock.mockResolvedValue(undefined);

    const result = await sendOrderThankYouEmailForOrder({ _id: orderId });

    expect(result).toEqual({ sent: true, email: "guest@gmail.com" });
    expect(userFindByIdMock).not.toHaveBeenCalled();
    expect(addOrderThankYouEmailJobMock).toHaveBeenCalledWith(
      "guest@gmail.com",
      expect.objectContaining({
        orderId,
        paymentMethod: "vnpay",
      })
    );
  });

  test("skips sending if thank-you email was already sent", async () => {
    orderFindOneAndUpdateMock.mockReturnValue({
      lean: jest.fn().mockResolvedValue(null),
    });

    const result = await sendOrderThankYouEmailForOrder({ _id: "65f1a2b3c4d5e6f7a8b9c0d3" });

    expect(result).toEqual({ sent: false, reason: "already_sent_or_missing" });
    expect(addOrderThankYouEmailJobMock).not.toHaveBeenCalled();
    expect(sendOrderThankYouEmailMock).not.toHaveBeenCalled();
  });

  test("falls back to direct email provider if queue fails", async () => {
    const orderId = "65f1a2b3c4d5e6f7a8b9c0d4";
    orderFindOneAndUpdateMock.mockReturnValue({
      lean: jest.fn().mockResolvedValue({
        _id: orderId,
        guest_email: "fallback@gmail.com",
        total_price: 500000,
        payment_method: "momo",
        shipping_address: { full_name: "Minh" },
      }),
    });
    orderItemFindMock.mockReturnValue({
      lean: jest.fn().mockResolvedValue([]),
    });
    addOrderThankYouEmailJobMock.mockRejectedValue(new Error("Redis unavailable"));
    sendOrderThankYouEmailMock.mockResolvedValue({ messageId: "direct-1" });

    const result = await sendOrderThankYouEmailForOrder({ _id: orderId });

    expect(result).toEqual({ sent: true, email: "fallback@gmail.com" });
    expect(sendOrderThankYouEmailMock).toHaveBeenCalledWith(
      "fallback@gmail.com",
      expect.objectContaining({
        orderId,
        paymentMethod: "momo",
      })
    );
  });
});
