/** Vài dấu hiệu hay gặp để người khám tự nhận ra khoa cần tới; khoa chưa nhập thì dùng mô tả. App dùng cùng quy tắc ở CatalogDepartment.signs. */
export function departmentSigns(department: { symptomKeywords?: string[] | null; triageDescription?: string | null; description?: string | null }) {
  const signs = (department.symptomKeywords || []).filter(Boolean).slice(0, 3).join(", ") || department.triageDescription || department.description || "";
  return signs.charAt(0).toUpperCase() + signs.slice(1);
}
