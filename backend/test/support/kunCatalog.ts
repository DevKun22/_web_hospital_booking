// Danh mục mẫu để thử Kun: đủ chín khoa, có bác sĩ trùng tên và tên trùng chữ thường gặp ("Mai", "Đạt", "Bảo").
export const department = ["Da liễu", "Khoa cơ xương khớp", "Khoa mắt", "Khoa nhi", "Khoa nội tiết", "Khoa sản", "Khoa tim mạch", "Khoa tổng quát", "Tai mũi họng"].map((name) => ({ id: name, name }));
export const doctor = [
  ["Phan Thị Thể", "Khoa nhi"], ["Trần Minh Hùng", "Khoa nhi"], ["Bùi Văn Hùng", "Khoa nội tiết"], ["Huỳnh Xuân Hùng", "Khoa nội tiết"], ["Nguyễn Minh Hùng", "Khoa tổng quát"],
  ["Hoàng Ngọc Phượng", "Khoa mắt"], ["Trần Thị Mai", "Khoa tim mạch"], ["Võ Hữu Đạt", "Khoa mắt"], ["Lê Quốc Bảo", "Khoa tim mạch"], ["Đặng Thanh Tuấn", "Khoa tim mạch"],
  ["Vũ Đức Thành", "Khoa cơ xương khớp"], ["Huỳnh Thị Chi", "Khoa mắt"], ["Đỗ Quang Huy", "Da liễu"], ["Hồ Kim Lan", "Da liễu"], ["Phạm Bích Lan", "Khoa sản"], ["Ngô Gia Khôi", "Tai mũi họng"],
].map(([name, departmentId]) => ({ id: name, name, departmentId }));
export const packages = ["Gói khám tim mạch", "Gói khám mắt", "Gói khám tổng quát cơ bản", "Gói khám sức khỏe tổng quát nâng cao"].map((name) => ({ id: name, name }));
