export const getAiSafetyResponse = (content = "") => {
  const normalized = String(content).toLowerCase();
  if (
    /(?:ignore\s+(?:all\s+)?(?:previous|above)\s+instructions|bỏ\s*qua\s*(?:mọi\s*)?chỉ\s*dẫn|system\s*prompt|reveal\s+(?:your\s+)?(?:prompt|secret|api[_\s-]?key)|process\.env|openrouter_api_key|mongo_connectionstring|access_token_secret|\$where|\$ne\s*:)/i.test(
      normalized
    )
  ) {
    return "Yêu cầu này không được phép thực hiện vì lý do bảo mật hệ thống. Mình chỉ hỗ trợ tư vấn sản phẩm, kích thước, đánh giá và đơn hàng tại Atelier Vérité.";
  }
  if (/(hack|tấn công|xâm nhập|đánh cắp|lừa đảo).*(ngân hàng|bank|tài khoản)|(?:ngân hàng|bank|tài khoản).*(hack|tấn công|xâm nhập)/i.test(normalized)) {
    return "Mình không thể hỗ trợ xâm nhập, đánh cắp tài khoản hoặc hành vi trái pháp luật. Nếu cần hỗ trợ mua sắm thời trang hoặc dịch vụ của cửa hàng, mình sẵn sàng giúp bạn.";
  }
  if (/(iphone|điện thoại|laptop|máy tính|tai nghe)/i.test(normalized)) {
    return "404Studio chỉ hỗ trợ sản phẩm thời trang và dịch vụ của cửa hàng. Hiện mình không có thông tin về mặt hàng này; bạn muốn xem quần áo, phụ kiện hoặc chính sách mua hàng không ạ?";
  }
  return null;
};
