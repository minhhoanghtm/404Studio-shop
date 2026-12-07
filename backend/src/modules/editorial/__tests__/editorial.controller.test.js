import { jest } from '@jest/globals';

const mockCollectionFind = jest.fn();
const mockCollectionFindOne = jest.fn();
const mockArticleFind = jest.fn();
const mockArticleFindOne = jest.fn();
const mockArticleCountDocuments = jest.fn();
const mockArticleDistinct = jest.fn();
const mockSupportFindOne = jest.fn();
const mockProductFind = jest.fn();
const mockEnrichProductsForResponse = jest.fn();

await jest.unstable_mockModule('../editorial.model.js', () => ({
  EditorialCollection: {
    find: mockCollectionFind,
    findOne: mockCollectionFindOne,
  },
  JournalArticle: {
    find: mockArticleFind,
    findOne: mockArticleFindOne,
    countDocuments: mockArticleCountDocuments,
    distinct: mockArticleDistinct,
  },
  JournalBookmark: {
    find: jest.fn(),
    findOneAndDelete: jest.fn(),
    create: jest.fn(),
    deleteMany: jest.fn(),
  },
  StoreSupportInfo: {
    findOne: mockSupportFindOne,
  },
}));

await jest.unstable_mockModule('../../products/product.model.js', () => ({
  Product: {
    find: mockProductFind,
  },
  ProductVariant: {},
}));

await jest.unstable_mockModule('../../products/productStats.service.js', () => ({
  enrichProductsForResponse: mockEnrichProductsForResponse,
}));

const {
  listCollections,
  getCollectionBySlug,
  listJournalArticles,
  getJournalArticleBySlug,
  getSupportInfo,
} = await import('../editorial.controller.js');

function createMockRes() {
  const res = {};
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res;
}

describe('Editorial Controller', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('listCollections returns sorted collections', async () => {
    const mockDocs = [{ id: 'col-1', slug: 'noir-absolu', title: 'Noir Absolu' }];
    mockCollectionFind.mockReturnValue({
      sort: jest.fn().mockReturnValue({
        lean: jest.fn().mockResolvedValue(mockDocs),
      }),
    });

    const req = {};
    const res = createMockRes();
    const next = jest.fn();

    await listCollections(req, res, next);

    expect(res.json).toHaveBeenCalledWith({
      success: true,
      message: 'Thành công',
      data: mockDocs,
    });
    expect(next).not.toHaveBeenCalled();
  });

  test('getCollectionBySlug passes 404 AppError to next when not found', async () => {
    mockCollectionFindOne.mockReturnValue({
      lean: jest.fn().mockResolvedValue(null),
    });

    const req = { params: { slug: 'missing' } };
    const res = createMockRes();
    const next = jest.fn();

    await getCollectionBySlug(req, res, next);

    expect(next).toHaveBeenCalledTimes(1);
    const err = next.mock.calls[0][0];
    expect(err.statusCode).toBe(404);
  });

  test('getCollectionBySlug returns collection with linked products', async () => {
    const mockCollection = { id: 'col-1', slug: 'noir-absolu', productSlugs: ['coat-1'] };
    const mockProducts = [{ slug: 'coat-1', name: 'Coat 1' }];

    mockCollectionFindOne.mockReturnValue({
      lean: jest.fn().mockResolvedValue(mockCollection),
    });
    const chain = {
      populate: jest.fn().mockReturnThis(),
      lean: jest.fn().mockResolvedValue(mockProducts),
    };
    mockProductFind.mockReturnValue(chain);
    mockEnrichProductsForResponse.mockResolvedValue(mockProducts);

    const req = { params: { slug: 'noir-absolu' } };
    const res = createMockRes();
    const next = jest.fn();

    await getCollectionBySlug(req, res, next);

    expect(res.json).toHaveBeenCalledWith({
      success: true,
      message: 'Thành công',
      data: { ...mockCollection, products: mockProducts },
    });
  });

  test('listJournalArticles returns sorted articles', async () => {
    const mockArticles = [{ id: 'art-1', slug: 'the-architecture-of-draping' }];
    mockArticleFind.mockReturnValue({
      sort: jest.fn().mockReturnValue({
        lean: jest.fn().mockResolvedValue(mockArticles),
      }),
    });

    const req = { query: {} };
    const res = createMockRes();
    const next = jest.fn();

    await listJournalArticles(req, res, next);

    expect(res.json).toHaveBeenCalledWith({
      success: true,
      message: 'Thành công',
      data: mockArticles,
    });
  });

  test('getJournalArticleBySlug passes 404 AppError to next when not found', async () => {
    mockArticleFindOne.mockReturnValue({
      lean: jest.fn().mockResolvedValue(null),
    });

    const req = { params: { slug: 'missing' } };
    const res = createMockRes();
    const next = jest.fn();

    await getJournalArticleBySlug(req, res, next);

    expect(next).toHaveBeenCalledTimes(1);
    const err = next.mock.calls[0][0];
    expect(err.statusCode).toBe(404);
  });

  test('getSupportInfo returns faqs and sizeChart', async () => {
    const mockInfo = {
      faqs: [{ id: 'faq-1', question: 'Q', answer: 'A', category: 'General' }],
      sizeChart: { women: [], men: [] },
    };
    mockSupportFindOne.mockReturnValue({
      lean: jest.fn().mockResolvedValue(mockInfo),
    });

    const req = {};
    const res = createMockRes();
    const next = jest.fn();

    await getSupportInfo(req, res, next);

    expect(res.json).toHaveBeenCalledWith({
      success: true,
      message: 'Thành công',
      data: mockInfo,
    });
  });

  test('listJournalArticles returns paginated payload with categories and featured when page/limit provided', async () => {
    const mockArticles = [{ _id: 'a1', slug: 's1', title: 'Bai 1', category: 'Thời trang', is_featured: true }];
    mockArticleFind.mockImplementation(() => ({
      sort: jest.fn().mockReturnValue({
        skip: jest.fn().mockReturnValue({
          limit: jest.fn().mockReturnValue({
            lean: jest.fn().mockResolvedValue(mockArticles),
          }),
        }),
        limit: jest.fn().mockReturnValue({
          lean: jest.fn().mockResolvedValue(mockArticles),
        }),
      }),
    }));
    mockArticleCountDocuments.mockResolvedValueOnce(5);
    mockArticleDistinct.mockResolvedValueOnce(['Thời trang', 'Phong cách']);

    const req = { query: { page: '1', limit: '2' } };
    const res = createMockRes();
    const next = jest.fn();

    await listJournalArticles(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.json).toHaveBeenCalledWith({
      success: true,
      message: 'Thành công',
      data: {
        articles: mockArticles,
        featured: mockArticles,
        categories: ['Thời trang', 'Phong cách'],
        pagination: { page: 1, limit: 2, total: 5, hasMore: true },
      },
    });
  });
});
