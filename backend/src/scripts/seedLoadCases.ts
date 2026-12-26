/**
 * Nội dung chuyên môn của bộ dữ liệu mẫu: mỗi chuyên khoa có các tình huống khám riêng, mỗi tình huống đi trọn từ lý do khám
 * tới chẩn đoán, xét nghiệm và đơn thuốc, kèm độ tuổi và giới phù hợp. Chỉ là dữ liệu minh họa, chưa có bác sĩ duyệt và không dùng để điều trị.
 */
export type SampleGender = "MALE" | "FEMALE";

/** Thuốc bộ mẫu tự quản lý (mã LD-*). Thuốc nền có mã riêng nằm ở seedClinicData. */
export type SampleMedicine = { code: string; name: string; ingredient: string; strength: string; form: string; unit: string; price: number; note: string };
const med = (code: string, name: string, ingredient: string, strength: string, form: string, unit: string, price: number, note = "Dùng theo chỉ định của bác sĩ."): SampleMedicine => ({ code, name, ingredient, strength, form, unit, price, note });

export const SAMPLE_MEDICINES: SampleMedicine[] = [
  med("LD-014", "Cefuroxim", "Cefuroxim", "500mg", "Viên nén bao phim", "viên", 8_000, "Uống sau ăn."),
  med("LD-015", "Diclofenac", "Diclofenac", "50mg", "Viên nén bao tan trong ruột", "viên", 1_000, "Uống sau ăn, thận trọng khi có bệnh dạ dày."),
  med("LD-016", "Domperidon", "Domperidon", "10mg", "Viên nén", "viên", 1_000, "Uống trước ăn 15 đến 30 phút."),
  med("LD-017", "Lansoprazol", "Lansoprazol", "30mg", "Viên nang", "viên", 2_500, "Uống trước ăn sáng."),
  med("LD-018", "Gliclazid", "Gliclazid", "60mg", "Viên giải phóng kéo dài", "viên", 5_000, "Uống cùng bữa sáng."),
  med("LD-019", "Losartan", "Losartan", "50mg", "Viên nén bao phim", "viên", 2_500, "Không dùng cho phụ nữ mang thai."),
  med("LD-020", "Bisoprolol", "Bisoprolol", "5mg", "Viên nén bao phim", "viên", 2_500, "Không tự ngừng thuốc đột ngột."),
  med("LD-021", "Acetylcystein", "Acetylcystein", "200mg", "Bột pha", "gói", 2_000, "Pha với nước, uống sau ăn."),
  med("LD-022", "Natri clorid 0,9% rửa ngoài", "Natri clorid", "0,9%", "Dung dịch", "chai", 10_000, "Dùng ngoài, không tiêm truyền."),
  med("LD-023", "Povidon iod", "Povidon iod", "10%", "Dung dịch dùng ngoài", "chai", 15_000, "Dùng ngoài da."),
  med("LD-024", "Kẽm gluconat", "Kẽm gluconat", "70mg", "Viên nén", "viên", 1_500, "Uống sau ăn."),
  med("LD-025", "Sắt fumarat + Acid folic", "Sắt, acid folic", "60mg + 0,4mg", "Viên nén bao phim", "viên", 1_500, "Uống xa bữa ăn, không uống cùng trà, cà phê."),
  med("LD-026", "Canxi + Vitamin D3", "Canxi carbonat, vitamin D3", "500mg + 200IU", "Viên nén bao phim", "viên", 2_000, "Uống buổi sáng hoặc trưa."),
  med("LD-027", "Prednisolon", "Prednisolon", "5mg", "Viên nén", "viên", 500, "Uống sau ăn sáng, không tự kéo dài."),
  med("LD-028", "Metronidazol", "Metronidazol", "250mg", "Viên nén", "viên", 700, "Không uống rượu bia khi dùng thuốc."),
  med("LD-029", "Ciprofloxacin", "Ciprofloxacin", "500mg", "Viên nén bao phim", "viên", 1_800, "Không dùng cho trẻ em và phụ nữ mang thai."),
  med("LD-030", "Hydrocortison kem", "Hydrocortison", "1%", "Kem bôi da", "tuýp", 25_000, "Bôi lớp mỏng, không dùng kéo dài."),
  med("LD-031", "Clotrimazol kem", "Clotrimazol", "1%", "Kem bôi da", "tuýp", 18_000, "Bôi lên vùng da bệnh đã rửa sạch, lau khô."),
  med("LD-033", "Berberin", "Berberin clorid", "100mg", "Viên nén", "viên", 600),
  med("LD-034", "Simethicon", "Simethicon", "40mg", "Viên nhai", "viên", 1_000, "Nhai kỹ sau ăn."),
  med("LD-035", "Alpha chymotrypsin", "Alpha chymotrypsin", "4,2mg", "Viên nén", "viên", 1_500, "Ngậm dưới lưỡi hoặc uống theo chỉ định."),
  med("LD-036", "Paracetamol gói trẻ em", "Paracetamol", "250mg", "Bột sủi", "gói", 3_000, "Các lần uống cách nhau ít nhất 4 đến 6 giờ."),
  med("LD-037", "Tobramycin nhỏ mắt", "Tobramycin", "0,3%", "Dung dịch nhỏ mắt", "lọ", 28_000, "Bỏ lọ sau 15 ngày kể từ khi mở nắp."),
  med("LD-038", "Nước mắt nhân tạo", "Natri hyaluronat", "0,1%", "Dung dịch nhỏ mắt", "lọ", 55_000, "Tháo kính áp tròng trước khi nhỏ."),
  med("LD-039", "Olopatadin nhỏ mắt", "Olopatadin", "0,1%", "Dung dịch nhỏ mắt", "lọ", 75_000, "Tháo kính áp tròng trước khi nhỏ."),
  med("LD-040", "Levothyroxin", "Levothyroxin natri", "50mcg", "Viên nén", "viên", 1_200, "Uống buổi sáng khi đói."),
  med("LD-041", "Betahistin", "Betahistin", "16mg", "Viên nén", "viên", 2_500, "Uống cùng bữa ăn."),
  med("LD-042", "Glucosamin", "Glucosamin sulfat", "500mg", "Viên nang", "viên", 3_000, "Uống cùng bữa ăn."),
  med("LD-043", "Eperison", "Eperison", "50mg", "Viên nén bao phim", "viên", 2_000, "Uống sau ăn, có thể gây buồn ngủ."),
  med("LD-044", "Fluticason xịt mũi", "Fluticason propionat", "50mcg/liều", "Hỗn dịch xịt mũi", "lọ", 95_000, "Lắc kỹ trước khi xịt."),
  med("LD-045", "Adapalen gel", "Adapalen", "0,1%", "Gel bôi da", "tuýp", 75_000, "Bôi buổi tối, không dùng cho phụ nữ mang thai."),
  med("LD-046", "Clotrimazol viên đặt", "Clotrimazol", "500mg", "Viên đặt âm đạo", "viên", 25_000, "Đặt buổi tối trước khi ngủ."),
  med("LD-047", "Kem dưỡng ẩm Urea", "Urea", "10%", "Kem bôi da", "tuýp", 60_000, "Bôi sau khi tắm, khi da còn ẩm."),
  med("LD-048", "Acetylcystein trẻ em", "Acetylcystein", "100mg", "Bột pha", "gói", 1_500, "Pha với nước, uống sau ăn."),
];
/** Thuốc LD-* từng nạp nhưng trùng với thuốc nền: ẩn khỏi danh mục (sổ kho không cho xóa). */
export const RETIRED_MEDICINE_CODES = [...Array.from({ length: 13 }, (_, index) => `LD-${String(index + 1).padStart(3, "0")}`), "LD-032"];

/** Thuốc đếm được (viên, gói): dose là số đơn vị mỗi lần, số lượng = liều x lần mỗi ngày x số ngày. Dạng lọ, tuýp: ghi liều bằng chữ và cấp theo `packs`. */
export type SampleDrug = { code: string; dose: number | string; perDay: number; days: number; packs?: number; how?: string };
const rx = (code: string, dose: number, perDay: number, days: number, how = "Uống sau ăn"): SampleDrug => ({ code, dose, perDay, days, how });
const topical = (code: string, dose: string, perDay: number, days: number, how: string, packs = 1): SampleDrug => ({ code, dose, perDay, days, how, packs });
export const drugQuantity = (drug: SampleDrug) => (typeof drug.dose === "number" ? Math.ceil(drug.dose * drug.perDay * drug.days) : (drug.packs ?? 1));

/** Giá trị xét nghiệm lấy ngẫu nhiên trong [min, max]; `note` phải đúng với cả khoảng đó. */
export type SampleLab = { name: string; min: number; max: number; digits: number; unit: string; range: string; note: string } | { name: string; text: string; note: string };
const lab = (name: string, min: number, max: number, digits: number, unit: string, range: string, note = "Trong giới hạn bình thường"): SampleLab => ({ name, min, max, digits, unit, range, note });
const finding = (name: string, text: string, note: string): SampleLab => ({ name, text, note });
const OK = {
  glucose: lab("Glucose máu lúc đói", 4.2, 5.5, 1, "mmol/L", "3,9 - 5,6"),
  cholesterol: lab("Cholesterol toàn phần", 3.9, 5.0, 1, "mmol/L", "< 5,2"),
  creatinin: lab("Creatinin", 65, 95, 0, "µmol/L", "53 - 106"),
  ast: lab("AST (SGOT)", 16, 34, 0, "U/L", "< 40"),
  alt: lab("ALT (SGPT)", 14, 35, 0, "U/L", "< 41"),
  wbc: lab("Bạch cầu", 5.0, 9.2, 1, "G/L", "4,0 - 10,0"),
  urine: finding("Tổng phân tích nước tiểu", "Âm tính với protein, glucose, hồng cầu", "Bình thường"),
  ecg: finding("Điện tâm đồ", "Nhịp xoang đều", "Chưa ghi nhận bất thường"),
};

export type SampleCase = {
  diagnosis: string; weight: number; ages: [number, number]; gender?: SampleGender; reasons: string[]; symptoms: string; treatment: string;
  labs?: SampleLab[]; drugs?: SampleDrug[]; followUp?: number; /** Dùng khi người khám đặt gói khám. */ inPackage?: boolean;
};

export const CASES_BY_DEPARTMENT: Record<string, SampleCase[]> = {
  "Khoa tổng quát": [
    { diagnosis: "Nhiễm siêu vi", weight: 3, ages: [18, 65], reasons: ["Sốt, đau mỏi người", "Sốt nhẹ, ớn lạnh hai ngày nay"], symptoms: "Sốt 38 độ C, đau mỏi cơ, không khó thở.", treatment: "Nghỉ ngơi, uống nhiều nước, hạ sốt khi trên 38,5 độ C. Quay lại khám nếu sốt quá 3 ngày.", labs: [OK.wbc], drugs: [rx("PARA500", 1, 3, 3, "Uống khi sốt trên 38,5 độ C, cách nhau ít nhất 4 đến 6 giờ"), rx("VITC500", 1, 1, 5), rx("ORS", 1, 2, 3, "Pha đúng lượng nước ghi trên gói")] },
    { diagnosis: "Viêm dạ dày", weight: 3, ages: [18, 75], reasons: ["Đau vùng thượng vị, đầy bụng", "Ợ chua, đau bụng sau ăn"], symptoms: "Đau âm ỉ thượng vị, đầy hơi sau ăn, không sụt cân.", treatment: "Ăn đúng bữa, hạn chế đồ chua cay, rượu bia. Tái khám sau 2 tuần.", drugs: [rx("OME20", 1, 1, 14, "Uống trước ăn sáng 30 phút"), rx("LD-034", 1, 2, 7, "Nhai kỹ sau ăn")], followUp: 14 },
    { diagnosis: "Mệt mỏi do căng thẳng, thiếu ngủ", weight: 2, ages: [20, 60], reasons: ["Mệt mỏi, khó ngủ", "Hay mệt, giảm tập trung"], symptoms: "Ngủ dưới 5 giờ mỗi đêm, mệt vào buổi chiều, khám chưa ghi nhận bất thường.", treatment: "Ngủ đúng giờ, giảm cà phê buổi chiều, tập thể dục nhẹ mỗi ngày.", labs: [OK.glucose, OK.wbc] },
    { diagnosis: "Tiêu chảy cấp", weight: 2, ages: [18, 70], reasons: ["Đi ngoài nhiều lần, đau bụng", "Tiêu chảy sau khi ăn ngoài"], symptoms: "Đi ngoài phân lỏng 4 đến 5 lần mỗi ngày, không sốt cao, không có máu.", treatment: "Bù nước, ăn thức ăn mềm. Khám lại ngay nếu có máu trong phân hoặc sốt cao.", drugs: [rx("ORS", 1, 3, 3, "Pha đúng lượng nước ghi trên gói"), rx("LD-033", 2, 2, 3)] },
    { diagnosis: "Sức khỏe hiện tại ổn định", weight: 4, inPackage: true, ages: [18, 75], reasons: ["Khám sức khỏe định kỳ", "Kiểm tra sức khỏe tổng quát"], symptoms: "Không có triệu chứng bất thường.", treatment: "Duy trì ăn uống cân đối, vận động đều. Khám lại sau 12 tháng.", labs: [OK.glucose, OK.cholesterol, OK.ast, OK.alt, OK.creatinin, OK.urine] },
    { diagnosis: "Rối loạn mỡ máu mức độ nhẹ", weight: 2, inPackage: true, ages: [35, 75], reasons: ["Khám sức khỏe định kỳ", "Muốn kiểm tra mỡ máu"], symptoms: "Không có triệu chứng, phát hiện qua xét nghiệm.", treatment: "Giảm mỡ động vật, tập thể dục 150 phút mỗi tuần. Xét nghiệm lại sau 3 tháng.", labs: [lab("Cholesterol toàn phần", 5.5, 6.2, 1, "mmol/L", "< 5,2", "Cao hơn mức khuyến nghị"), OK.glucose, OK.alt], followUp: 90 },
  ],
  "Khoa tim mạch": [
    { diagnosis: "Tăng huyết áp độ 1", weight: 5, ages: [40, 80], reasons: ["Đo huyết áp tại nhà thấy cao", "Tái khám huyết áp"], symptoms: "Huyết áp tại phòng khám 150/95 mmHg, không đau ngực.", treatment: "Giảm muối, theo dõi huyết áp mỗi sáng và ghi lại. Tái khám sau 1 tháng.", labs: [OK.creatinin, OK.ecg], drugs: [rx("AMLO5", 1, 1, 30, "Uống vào một giờ cố định mỗi sáng")], followUp: 30 },
    { diagnosis: "Tăng huyết áp kèm rối loạn mỡ máu", weight: 3, ages: [45, 80], reasons: ["Tái khám huyết áp và mỡ máu", "Nhức đầu, huyết áp cao"], symptoms: "Huyết áp 155/95 mmHg, thỉnh thoảng nhức đầu vùng gáy.", treatment: "Ăn nhạt, giảm mỡ, dùng thuốc đều. Tái khám sau 1 tháng.", labs: [lab("LDL cholesterol", 3.6, 4.6, 1, "mmol/L", "< 3,4", "Cao hơn mức khuyến nghị"), OK.creatinin], drugs: [rx("LD-019", 1, 1, 30, "Uống vào một giờ cố định mỗi sáng"), rx("ATOR20", 1, 1, 30, "Uống buổi tối")], followUp: 30 },
    { diagnosis: "Hồi hộp do nhịp nhanh xoang", weight: 2, ages: [20, 60], reasons: ["Hồi hộp, tim đập nhanh", "Tim đập nhanh khi lo lắng"], symptoms: "Nhịp tim 100 lần/phút, đều, không khó thở.", treatment: "Giảm cà phê, trà đặc, ngủ đủ giấc. Khám lại nếu có ngất hoặc đau ngực.", labs: [finding("Điện tâm đồ", "Nhịp nhanh xoang, đều", "Không có dấu hiệu thiếu máu cơ tim")] },
    { diagnosis: "Đau ngực không do tim", weight: 2, ages: [20, 65], reasons: ["Đau tức ngực khi xoay người", "Tức ngực nhẹ vài ngày nay"], symptoms: "Đau tăng khi ấn vào thành ngực, không lan, không khó thở.", treatment: "Nghỉ ngơi, tránh mang vác nặng. Đến cấp cứu ngay nếu đau dữ dội hoặc khó thở.", labs: [OK.ecg], drugs: [rx("PARA500", 1, 2, 5)] },
    { diagnosis: "Chưa ghi nhận bệnh tim mạch", weight: 3, inPackage: true, ages: [30, 75], reasons: ["Tầm soát tim mạch", "Khám tim mạch định kỳ"], symptoms: "Không đau ngực, không khó thở khi gắng sức.", treatment: "Duy trì vận động, theo dõi huyết áp. Khám lại sau 12 tháng.", labs: [OK.ecg, finding("Siêu âm tim", "Chức năng tâm thu thất trái bảo tồn", "Bình thường"), OK.cholesterol] },
  ],
  "Khoa nội tiết": [
    { diagnosis: "Đái tháo đường type 2", weight: 5, ages: [40, 80], reasons: ["Tái khám đái tháo đường", "Khát nhiều, tiểu nhiều"], symptoms: "Khát nước, tiểu nhiều lần, không sụt cân nhanh.", treatment: "Giảm tinh bột nhanh, đi bộ 30 phút mỗi ngày, theo dõi đường huyết. Tái khám sau 1 tháng.", labs: [lab("Glucose máu lúc đói", 7.4, 9.6, 1, "mmol/L", "3,9 - 5,6", "Cao hơn bình thường"), lab("HbA1c", 6.8, 8.0, 1, "%", "< 5,7", "Cao hơn bình thường"), OK.creatinin], drugs: [rx("MET850", 1, 2, 30)], followUp: 30 },
    { diagnosis: "Đái tháo đường type 2, đường huyết chưa đạt mục tiêu", weight: 2, ages: [45, 80], reasons: ["Đường huyết cao dù đang uống thuốc"], symptoms: "Đường huyết buổi sáng tại nhà thường trên 9 mmol/L.", treatment: "Phối hợp thuốc, đề phòng hạ đường huyết, mang theo kẹo ngọt. Tái khám sau 1 tháng.", labs: [lab("HbA1c", 8.1, 9.2, 1, "%", "< 5,7", "Cao hơn mục tiêu điều trị"), OK.creatinin], drugs: [rx("MET850", 1, 2, 30), rx("LD-018", 1, 1, 30, "Uống cùng bữa sáng")], followUp: 30 },
    { diagnosis: "Suy giáp", weight: 2, ages: [25, 70], reasons: ["Mệt mỏi, tăng cân, sợ lạnh", "Tái khám tuyến giáp"], symptoms: "Mệt mỏi, da khô, tăng 3 kg trong 2 tháng.", treatment: "Uống thuốc đều mỗi sáng khi đói, xét nghiệm lại sau 6 tuần.", labs: [lab("TSH", 7.2, 14.5, 1, "mIU/L", "0,4 - 4,0", "Cao hơn bình thường")], drugs: [rx("LD-040", 1, 1, 42, "Uống buổi sáng khi đói, trước ăn 30 phút")], followUp: 42 },
    { diagnosis: "Tiền đái tháo đường", weight: 3, inPackage: true, ages: [30, 70], reasons: ["Tầm soát đái tháo đường", "Gia đình có người bị đái tháo đường"], symptoms: "Không có triệu chứng, phát hiện qua xét nghiệm.", treatment: "Giảm cân nếu thừa cân, ăn ít đồ ngọt, vận động đều. Xét nghiệm lại sau 6 tháng.", labs: [lab("Glucose máu lúc đói", 5.8, 6.7, 1, "mmol/L", "3,9 - 5,6", "Cao hơn bình thường"), lab("HbA1c", 5.8, 6.3, 1, "%", "< 5,7", "Mức tiền đái tháo đường")] },
    { diagnosis: "Chưa ghi nhận rối loạn đường huyết", weight: 3, inPackage: true, ages: [25, 70], reasons: ["Tầm soát đái tháo đường", "Kiểm tra đường huyết định kỳ"], symptoms: "Không có triệu chứng bất thường.", treatment: "Duy trì cân nặng hợp lý. Tầm soát lại sau 12 tháng.", labs: [OK.glucose, lab("HbA1c", 4.9, 5.5, 1, "%", "< 5,7"), OK.cholesterol] },
  ],
  "Khoa cơ xương khớp": [
    { diagnosis: "Thoái hóa khớp gối", weight: 4, ages: [50, 85], reasons: ["Đau khớp gối khi leo cầu thang", "Cứng gối buổi sáng"], symptoms: "Đau gối khi vận động, cứng khớp dưới 30 phút buổi sáng.", treatment: "Giảm cân, tập cơ đùi, tránh ngồi xổm. Tái khám sau 1 tháng.", labs: [finding("X-quang khớp gối", "Hẹp nhẹ khe khớp, có gai xương", "Thoái hóa khớp gối")], drugs: [rx("PARA500", 1, 3, 7), rx("LD-042", 1, 3, 30, "Uống cùng bữa ăn")], followUp: 30 },
    { diagnosis: "Đau thắt lưng do căng cơ", weight: 4, ages: [20, 60], reasons: ["Đau lưng sau khi bê đồ nặng", "Đau lưng do ngồi nhiều"], symptoms: "Đau vùng thắt lưng, không lan xuống chân, không tê.", treatment: "Chườm ấm, tránh mang vác, tập giãn cơ. Khám lại nếu tê hoặc yếu chân.", drugs: [rx("IBU400", 1, 2, 5), rx("LD-043", 1, 3, 7)] },
    { diagnosis: "Hội chứng cổ vai gáy", weight: 3, ages: [22, 65], reasons: ["Đau cổ vai gáy", "Mỏi cổ khi làm việc máy tính"], symptoms: "Căng cơ vùng cổ vai, đau tăng khi cúi lâu.", treatment: "Chỉnh tư thế ngồi, nghỉ mỗi 45 phút, tập cổ vai hằng ngày.", drugs: [rx("LD-043", 1, 3, 7), rx("PARA500", 1, 2, 5)] },
    { diagnosis: "Bong gân cổ chân nhẹ", weight: 2, ages: [18, 50], reasons: ["Trẹo chân khi chơi thể thao"], symptoms: "Sưng nhẹ mắt cá ngoài, vẫn đi lại được.", treatment: "Nghỉ ngơi, chườm lạnh 48 giờ đầu, băng ép, kê cao chân.", labs: [finding("X-quang cổ chân", "Không thấy đường gãy xương", "Không gãy xương")], drugs: [rx("IBU400", 1, 2, 5), rx("LD-035", 2, 3, 5, "Ngậm dưới lưỡi cho tan dần")] },
    { diagnosis: "Chưa ghi nhận bệnh lý xương khớp", weight: 3, inPackage: true, ages: [30, 75], reasons: ["Khám xương khớp định kỳ", "Tầm soát loãng xương"], symptoms: "Vận động các khớp bình thường.", treatment: "Tập thể dục đều, bổ sung thực phẩm giàu canxi. Khám lại sau 12 tháng.", labs: [lab("Acid uric", 230, 380, 0, "µmol/L", "< 420"), finding("Đo mật độ xương", "T-score trên -1,0", "Bình thường")] },
  ],
  "Khoa nhi": [
    { diagnosis: "Viêm họng cấp ở trẻ", weight: 4, ages: [4, 8], reasons: ["Trẻ sốt, đau họng", "Trẻ ho, kém ăn"], symptoms: "Sốt 38,5 độ C, họng đỏ, trẻ vẫn chơi được.", treatment: "Cho trẻ uống nhiều nước, ăn mềm. Khám lại nếu sốt quá 3 ngày hoặc trẻ li bì.", drugs: [rx("LD-036", 1, 3, 3, "Uống khi sốt trên 38,5 độ C, cách nhau ít nhất 4 đến 6 giờ")] },
    { diagnosis: "Viêm mũi họng do siêu vi", weight: 4, ages: [1, 12], reasons: ["Trẻ sổ mũi, hắt hơi", "Trẻ ho, nghẹt mũi về đêm"], symptoms: "Chảy mũi trong, ho ít, không khó thở.", treatment: "Nhỏ mũi bằng nước muối, giữ ấm, theo dõi nhịp thở.", drugs: [topical("NACL09", "2 giọt", 3, 5, "Nhỏ mỗi bên mũi rồi lau sạch")] },
    { diagnosis: "Viêm phế quản cấp ở trẻ", weight: 2, ages: [4, 8], reasons: ["Trẻ ho có đờm nhiều ngày"], symptoms: "Ho đờm 5 ngày, không rút lõm lồng ngực.", treatment: "Uống nhiều nước, vỗ lưng nhẹ. Khám ngay nếu trẻ thở nhanh.", labs: [finding("X-quang ngực", "Không có hình ảnh viêm phổi", "Bình thường")], drugs: [rx("LD-048", 1, 2, 5, "Pha với nước, uống sau ăn"), rx("LD-036", 1, 2, 2, "Uống khi sốt trên 38,5 độ C, cách nhau ít nhất 4 đến 6 giờ")] },
    { diagnosis: "Rối loạn tiêu hóa ở trẻ", weight: 2, ages: [2, 12], reasons: ["Trẻ đi ngoài phân lỏng", "Trẻ đau bụng, biếng ăn"], symptoms: "Đi ngoài lỏng 3 lần mỗi ngày, không mất nước.", treatment: "Bù nước, chia nhỏ bữa ăn. Khám ngay nếu trẻ nôn nhiều hoặc mệt lả.", drugs: [rx("ORS", 1, 2, 3, "Pha đúng lượng nước ghi trên gói, cho uống từng ngụm")] },
    { diagnosis: "Trẻ phát triển bình thường", weight: 4, inPackage: true, ages: [1, 14], reasons: ["Khám sức khỏe định kỳ cho trẻ", "Kiểm tra chiều cao, cân nặng"], symptoms: "Chiều cao, cân nặng phù hợp lứa tuổi.", treatment: "Ăn đa dạng, ngủ đủ, tiêm chủng đúng lịch. Khám lại sau 6 tháng." },
    { diagnosis: "Biếng ăn, chậm tăng cân", weight: 2, inPackage: true, ages: [1, 7], reasons: ["Trẻ biếng ăn, chậm tăng cân"], symptoms: "Không tăng cân trong 2 tháng, khám chưa thấy bệnh lý cấp tính.", treatment: "Điều chỉnh thực đơn, không ép ăn. Theo dõi cân nặng, tái khám sau 1 tháng.", labs: [lab("Hemoglobin", 11.6, 13.2, 1, "g/dL", "11,0 - 14,0")], followUp: 30 },
  ],
  "Khoa sản": [
    { diagnosis: "Thai phát triển bình thường", weight: 5, inPackage: true, gender: "FEMALE", ages: [20, 40], reasons: ["Khám thai định kỳ", "Siêu âm thai theo lịch"], symptoms: "Không đau bụng, không ra huyết, thai máy tốt.", treatment: "Ăn đủ chất, khám thai theo lịch. Đến viện ngay nếu đau bụng, ra huyết.", labs: [finding("Siêu âm thai", "Tim thai đều, phát triển phù hợp tuổi thai", "Bình thường"), OK.urine], drugs: [rx("LD-025", 1, 1, 30, "Uống xa bữa ăn, không uống cùng trà, cà phê"), rx("LD-026", 1, 1, 30, "Uống buổi trưa, cách viên sắt ít nhất 2 giờ")], followUp: 28 },
    { diagnosis: "Viêm âm đạo do nấm", weight: 2, gender: "FEMALE", ages: [20, 50], reasons: ["Ngứa, khí hư bất thường"], symptoms: "Khí hư trắng đục, ngứa, không đau bụng dưới.", treatment: "Giữ vệ sinh khô thoáng, không thụt rửa sâu. Tái khám nếu còn triệu chứng sau 1 tuần.", labs: [finding("Soi tươi dịch âm đạo", "Có nấm men", "Phù hợp viêm do nấm")], drugs: [rx("LD-046", 1, 1, 1, "Đặt một liều duy nhất vào buổi tối")] },
    { diagnosis: "Rối loạn kinh nguyệt", weight: 3, gender: "FEMALE", ages: [18, 48], reasons: ["Kinh nguyệt không đều", "Trễ kinh, thử thai âm tính"], symptoms: "Chu kỳ dao động 25 đến 45 ngày, thử thai âm tính.", treatment: "Ghi lại chu kỳ, giảm căng thẳng. Tái khám sau 2 chu kỳ.", labs: [finding("Siêu âm phụ khoa", "Tử cung, hai buồng trứng bình thường", "Chưa ghi nhận bất thường")], followUp: 60 },
    { diagnosis: "Thống kinh", weight: 2, gender: "FEMALE", ages: [18, 35], reasons: ["Đau bụng nhiều khi hành kinh"], symptoms: "Đau bụng dưới ngày đầu kỳ kinh, siêu âm bình thường.", treatment: "Chườm ấm, vận động nhẹ. Khám lại nếu đau tăng dần.", drugs: [rx("IBU400", 1, 2, 3, "Uống sau ăn trong những ngày đau")] },
    { diagnosis: "Khám phụ khoa bình thường", weight: 2, gender: "FEMALE", ages: [21, 60], reasons: ["Khám phụ khoa định kỳ"], symptoms: "Không có triệu chứng bất thường.", treatment: "Khám phụ khoa lại sau 12 tháng.", labs: [finding("Xét nghiệm tế bào cổ tử cung", "Không thấy tế bào bất thường", "Bình thường")] },
  ],
  "Da liễu": [
    { diagnosis: "Mụn trứng cá mức độ nhẹ", weight: 4, ages: [18, 32], reasons: ["Nổi mụn ở mặt", "Mụn tái phát nhiều lần"], symptoms: "Mụn đầu đen, đầu trắng vùng trán và má, ít mụn viêm.", treatment: "Rửa mặt 2 lần mỗi ngày, dùng kem chống nắng, không nặn mụn. Tái khám sau 1 tháng.", drugs: [topical("LD-045", "Một lớp mỏng", 1, 30, "Bôi buổi tối sau khi rửa mặt, tránh vùng mắt")], followUp: 30 },
    { diagnosis: "Viêm da cơ địa", weight: 4, ages: [18, 60], reasons: ["Da khô, ngứa nhiều", "Ngứa tái phát khi trời lạnh"], symptoms: "Mảng da khô, đỏ, ngứa ở khuỷu tay.", treatment: "Dưỡng ẩm hằng ngày, tắm nước ấm nhanh, tránh xà phòng mạnh.", drugs: [topical("LD-030", "Một lớp mỏng", 2, 7, "Bôi lên vùng da đỏ, không quá 7 ngày"), topical("LD-047", "Một lớp mỏng", 2, 30, "Bôi sau khi tắm"), rx("CET10", 1, 1, 7, "Uống buổi tối")] },
    { diagnosis: "Mề đay cấp", weight: 3, ages: [18, 65], reasons: ["Nổi mẩn, ngứa da", "Nổi mẩn sau khi ăn hải sản"], symptoms: "Sẩn phù rải rác thân mình, không khó thở, không sưng môi.", treatment: "Tránh thức ăn nghi ngờ. Đến cấp cứu ngay nếu khó thở hoặc sưng môi, lưỡi.", drugs: [rx("LORA10", 1, 1, 7, "Uống vào một giờ cố định")] },
    { diagnosis: "Nấm da", weight: 3, ages: [18, 65], reasons: ["Mảng da tròn, ngứa", "Ngứa kẽ chân"], symptoms: "Mảng đỏ hình vòng, bờ rõ, ngứa khi ra mồ hôi.", treatment: "Giữ da khô, không dùng chung khăn. Bôi thuốc đủ thời gian dù đã hết ngứa.", labs: [finding("Soi nấm da", "Có sợi nấm", "Phù hợp nấm da")], drugs: [topical("LD-031", "Một lớp mỏng", 2, 21, "Bôi rộng ra ngoài vùng da bệnh khoảng 2 cm", 2)] },
    { diagnosis: "Da khô, chưa ghi nhận bệnh da liễu", weight: 2, inPackage: true, ages: [18, 65], reasons: ["Khám da định kỳ", "Tư vấn chăm sóc da"], symptoms: "Da khô nhẹ, không có tổn thương viêm.", treatment: "Dưỡng ẩm, chống nắng hằng ngày.", labs: [finding("Soi da", "Không thấy tổn thương nghi ngờ", "Bình thường")], drugs: [topical("LD-047", "Một lớp mỏng", 2, 30, "Bôi sau khi tắm")] },
  ],
  "Tai mũi họng": [
    { diagnosis: "Viêm mũi dị ứng", weight: 4, ages: [18, 65], reasons: ["Hắt hơi, chảy mũi buổi sáng", "Nghẹt mũi, ngứa mũi"], symptoms: "Hắt hơi từng tràng, chảy mũi trong, niêm mạc mũi nhợt.", treatment: "Tránh bụi, lông thú, rửa mũi hằng ngày. Tái khám sau 1 tháng.", labs: [finding("Nội soi mũi", "Niêm mạc phù nề, dịch trong", "Phù hợp viêm mũi dị ứng")], drugs: [topical("LD-044", "1 nhát xịt mỗi bên", 1, 30, "Xịt buổi sáng, hướng đầu xịt ra phía ngoài"), rx("LORA10", 1, 1, 10, "Uống vào một giờ cố định")], followUp: 30 },
    { diagnosis: "Viêm họng cấp", weight: 4, ages: [18, 65], reasons: ["Đau họng, nuốt vướng", "Ho, đau rát họng"], symptoms: "Họng đỏ, không có mủ, sốt nhẹ.", treatment: "Súc họng nước muối, uống ấm. Khám lại nếu sốt cao hoặc khó nuốt.", drugs: [rx("PARA500", 1, 3, 3), rx("LD-035", 2, 3, 5, "Ngậm dưới lưỡi cho tan dần")] },
    { diagnosis: "Viêm mũi xoang cấp nghi do vi khuẩn", weight: 2, ages: [18, 65], reasons: ["Nghẹt mũi, đau vùng mặt trên 10 ngày"], symptoms: "Chảy mũi đục, đau vùng má, kéo dài trên 10 ngày.", treatment: "Dùng kháng sinh đủ ngày, rửa mũi hằng ngày. Tái khám sau 1 tuần.", labs: [finding("Nội soi mũi xoang", "Dịch mủ khe giữa", "Phù hợp viêm mũi xoang")], drugs: [rx("AUG625", 1, 2, 7, "Uống đầu bữa ăn, đủ 7 ngày"), topical("NACL09", "3 giọt", 3, 7, "Nhỏ mỗi bên mũi", 2)], followUp: 7 },
    { diagnosis: "Chóng mặt do rối loạn tiền đình ngoại biên", weight: 2, ages: [30, 75], reasons: ["Chóng mặt khi đổi tư thế", "Ù tai, chóng mặt"], symptoms: "Chóng mặt từng cơn, không yếu liệt, nghe bình thường.", treatment: "Đổi tư thế chậm, ngủ đủ. Cấp cứu ngay nếu yếu tay chân hoặc nói khó.", drugs: [rx("LD-041", 1, 2, 14, "Uống cùng bữa ăn")], followUp: 14 },
    { diagnosis: "Tai mũi họng bình thường", weight: 3, inPackage: true, ages: [18, 70], reasons: ["Khám tai mũi họng định kỳ"], symptoms: "Không có triệu chứng bất thường.", treatment: "Không ngoáy tai sâu, khám lại sau 12 tháng.", labs: [finding("Nội soi tai mũi họng", "Màng nhĩ, mũi, họng bình thường", "Bình thường")] },
  ],
  "Khoa mắt": [
    { diagnosis: "Khô mắt do dùng màn hình nhiều", weight: 4, ages: [18, 55], reasons: ["Mỏi mắt, cay mắt khi dùng máy tính", "Khô rát mắt"], symptoms: "Cộm, khô rát cuối ngày, thị lực bình thường.", treatment: "Nghỉ mắt mỗi 20 phút, chớp mắt thường xuyên, chỉnh độ sáng màn hình.", drugs: [topical("LD-038", "1 giọt", 4, 30, "Nhỏ vào hai mắt", 2)] },
    { diagnosis: "Viêm kết mạc do vi khuẩn", weight: 3, ages: [18, 65], reasons: ["Đỏ mắt, nhiều ghèn", "Mắt đỏ, dính mi buổi sáng"], symptoms: "Kết mạc đỏ, ghèn vàng, không giảm thị lực.", treatment: "Rửa tay thường xuyên, không dùng chung khăn. Khám lại nếu nhìn mờ hoặc đau nhiều.", drugs: [topical("LD-037", "1 giọt", 4, 7, "Nhỏ vào mắt bị đỏ")] },
    { diagnosis: "Viêm kết mạc dị ứng", weight: 3, ages: [18, 60], reasons: ["Ngứa mắt, chảy nước mắt"], symptoms: "Ngứa hai mắt, chảy nước mắt trong, đỏ nhẹ.", treatment: "Tránh dụi mắt, chườm lạnh, tránh tác nhân gây dị ứng.", drugs: [topical("LD-039", "1 giọt", 2, 14, "Nhỏ vào hai mắt, cách nhau 6 đến 8 giờ")] },
    { diagnosis: "Cận thị", weight: 3, inPackage: true, ages: [18, 45], reasons: ["Nhìn xa mờ", "Đo lại độ kính"], symptoms: "Nhìn xa mờ, cải thiện khi thử kính.", treatment: "Đeo kính đúng độ, khám lại sau 6 đến 12 tháng.", labs: [finding("Đo khúc xạ", "Cận thị nhẹ hai mắt", "Có chỉ định đeo kính")] },
    { diagnosis: "Lão thị", weight: 2, inPackage: true, ages: [42, 75], reasons: ["Khó đọc chữ nhỏ", "Nhìn gần mờ"], symptoms: "Phải đưa sách ra xa để đọc, nhìn xa rõ.", treatment: "Đeo kính đọc sách phù hợp, khám mắt mỗi năm.", labs: [finding("Đo khúc xạ", "Cần kính nhìn gần", "Phù hợp lão thị"), finding("Đo nhãn áp", "Trong giới hạn hai mắt", "Bình thường")] },
  ],
};

/** Thế mạnh hiển thị ở trang bác sĩ, khớp với những bệnh khoa đó khám. */
export const EXPERTISE_BY_DEPARTMENT: Record<string, string[]> = {
  "Khoa tổng quát": ["Khám sức khỏe định kỳ", "Bệnh tiêu hóa thường gặp", "Tầm soát bệnh mạn tính"],
  "Khoa tim mạch": ["Tăng huyết áp", "Rối loạn mỡ máu", "Tầm soát tim mạch"],
  "Khoa nội tiết": ["Đái tháo đường", "Bệnh tuyến giáp", "Tầm soát rối loạn đường huyết"],
  "Khoa cơ xương khớp": ["Thoái hóa khớp", "Đau lưng", "Đau cổ vai gáy"],
  "Khoa nhi": ["Bệnh hô hấp ở trẻ", "Dinh dưỡng trẻ em", "Theo dõi phát triển"],
  "Khoa sản": ["Khám thai định kỳ", "Khám phụ khoa", "Rối loạn kinh nguyệt"],
  "Da liễu": ["Mụn trứng cá", "Viêm da cơ địa", "Nấm da"],
  "Tai mũi họng": ["Viêm mũi dị ứng", "Viêm xoang", "Nội soi tai mũi họng"],
  "Khoa mắt": ["Khô mắt", "Viêm kết mạc", "Đo khúc xạ"],
};
