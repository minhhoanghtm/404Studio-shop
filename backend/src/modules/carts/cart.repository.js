import { Cart, CartItem } from "./cart.model.js";

class CartRepository {
  // Cart methods
  async findByUserId(userId, { lean = false } = {}) {
    const query = Cart.findOne({ user_id: userId });
    return lean ? await query.lean() : await query;
  }

  async create(cartData) {
    return await Cart.create(cartData);
  }

  async findById(id) {
    return await Cart.findById(id);
  }

  async updateCart(id, updateData, options = { returnDocument: 'after' }) {
    return await Cart.findByIdAndUpdate(id, updateData, options);
  }

  async deleteCart(id) {
    return await Cart.findByIdAndDelete(id);
  }

  // CartItem methods
  async findItems(query = {}) {
    return await CartItem.find(query);
  }

  async findItemsWithDetails(query = {}) {
    return await CartItem.find(query)
      .populate({
        path: "product_id",
        select: "name slug new_price old_price image_url images is_active category_id productType",
      })
      .populate({
        path: "variant_id",
        select: "colorName color colorHex price image_url images sizes is_active",
        options: { strictPopulate: false },
      })
      .lean();
  }

  async findItemById(id) {
    return await CartItem.findById(id);
  }

  async findOneItem(query) {
    return await CartItem.findOne(query);
  }

  async createItem(itemData) {
    return await CartItem.create(itemData);
  }

  async updateItem(id, updateData, options = { returnDocument: 'after' }) {
    return await CartItem.findByIdAndUpdate(id, updateData, options);
  }

  async deleteItem(id) {
    return await CartItem.findByIdAndDelete(id);
  }

  async deleteItems(query = {}) {
    return await CartItem.deleteMany(query);
  }
}

export default new CartRepository();
