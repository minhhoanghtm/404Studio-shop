import { jest } from "@jest/globals";
import mongoose from "mongoose";

const mockOutfitFind = jest.fn();
const mockOutfitFindById = jest.fn();
const mockOutfitCreate = jest.fn();
const mockOutfitFindByIdAndDelete = jest.fn();
const mockOutfitCountDocuments = jest.fn();
const mockProductFind = jest.fn();
const mockInvalidateCtlCache = jest.fn();

jest.unstable_mockModule("../outfit.model.js", () => ({
  Outfit: {
    find: mockOutfitFind,
    findById: mockOutfitFindById,
    create: mockOutfitCreate,
    findByIdAndDelete: mockOutfitFindByIdAndDelete,
    countDocuments: mockOutfitCountDocuments,
  },
}));

jest.unstable_mockModule("../../products/product.model.js", () => ({
  Product: {
    find: mockProductFind,
  },
}));

jest.unstable_mockModule("../../products/completeTheLook.service.js", () => ({
  invalidateCompleteTheLookCache: mockInvalidateCtlCache,
}));

const { createOutfit, toggleOutfitStatus, deleteOutfit } = await import("../outfit.service.js");

function makeChain(result) {
  const chain = {
    populate: () => chain,
    select: () => chain,
    sort: () => chain,
    skip: () => chain,
    limit: () => chain,
    lean: async () => result,
  };
  return chain;
}

describe("outfit.service", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("creates an outfit and invalidates Complete-The-Look cache", async () => {
    const p1 = new mongoose.Types.ObjectId();
    const p2 = new mongoose.Types.ObjectId();
    const outfitId = new mongoose.Types.ObjectId();

    mockProductFind.mockReturnValueOnce(makeChain([{ _id: p1 }, { _id: p2 }]));
    mockOutfitCreate.mockResolvedValueOnce({ _id: outfitId });
    mockOutfitFindById.mockReturnValueOnce(
      makeChain({
        _id: outfitId,
        name: "Set Tối Giản",
        products: [{ _id: p1 }, { _id: p2 }],
        isActive: true,
      })
    );

    const created = await createOutfit({
      name: "Set Tối Giản",
      products: [String(p1), String(p2)],
      tags: ["minimal", "minimal"],
    });

    expect(created.name).toBe("Set Tối Giản");
    expect(mockInvalidateCtlCache).toHaveBeenCalledTimes(1);
  });

  it("rejects creating outfit when fewer than 2 unique products exist", async () => {
    const p1 = String(new mongoose.Types.ObjectId());
    await expect(
      createOutfit({ name: "Invalid", products: [p1, p1] })
    ).rejects.toMatchObject({ statusCode: 400 });
  });

  it("toggles outfit status and invalidates cache", async () => {
    const outfitId = new mongoose.Types.ObjectId();
    const doc = {
      _id: outfitId,
      isActive: true,
      save: jest.fn().mockResolvedValue(true),
    };
    mockOutfitFindById
      .mockResolvedValueOnce(doc)
      .mockReturnValueOnce(makeChain({ _id: outfitId, isActive: false }));

    const updated = await toggleOutfitStatus(String(outfitId));
    expect(doc.isActive).toBe(false);
    expect(doc.save).toHaveBeenCalledTimes(1);
    expect(updated.isActive).toBe(false);
    expect(mockInvalidateCtlCache).toHaveBeenCalledTimes(1);
  });

  it("deletes outfit and invalidates cache", async () => {
    const outfitId = String(new mongoose.Types.ObjectId());
    mockOutfitFindByIdAndDelete.mockReturnValueOnce({
      lean: async () => ({ _id: outfitId }),
    });

    const res = await deleteOutfit(outfitId);
    expect(res).toEqual({ deletedId: outfitId });
    expect(mockInvalidateCtlCache).toHaveBeenCalledTimes(1);
  });
});
