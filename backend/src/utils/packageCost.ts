/**
 * Giá một gói khám, dùng chung cho đặt lịch, danh mục và Kun: tổng các hạng mục được bao gồm (chưa khai giá từng mục thì lấy giá gốc) cộng phí dịch vụ.
 * Gói đã có mục khám nên không cộng phí khám của bác sĩ, chọn bác sĩ nào giá cũng như nhau. View "SearchDocument" tính cùng công thức trong SQL.
 */
export const packageCost = (pack: {
  basePrice: number;
  serviceFee: number;
  items?: { price: number; included: boolean }[];
}) => {
  const includedItemsTotal = (pack.items ?? []).reduce((total, item) => total + (item.included ? item.price : 0), 0);
  const packagePrice = includedItemsTotal || pack.basePrice;
  return { includedItemsTotal, packagePrice, total: packagePrice + pack.serviceFee };
};
