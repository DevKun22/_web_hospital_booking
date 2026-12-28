import { formatCurrency } from "@/lib/format";

type VisitCostInput = {
  packageName?: string | null;
  doctorName?: string | null;
  /** Giá gói khi khám theo gói, phí khám của bác sĩ khi khám theo bác sĩ. */
  price: number;
  serviceFee?: number;
  bhytDiscount?: number;
};

export const COST_NOTE = {
  package: "Chưa gồm thuốc và chỉ định thêm ngoài gói, nếu có.",
  doctor: "Chưa gồm thuốc, xét nghiệm và chỉ định thêm, nếu có.",
};

/** Các dòng chi phí của một lịch khám. Khám theo gói thì khám với bác sĩ đã nằm trong giá gói, nên ghi "Đã gồm" thay vì một số tiền. */
export const visitCostLines = ({ packageName, doctorName, price, serviceFee = 0, bhytDiscount = 0 }: VisitCostInput) => {
  const exam = doctorName ? `Khám với ${doctorName}` : "Phí khám";
  return [
    ...(packageName
      ? [{ label: packageName, value: formatCurrency(price) }, { label: exam, value: "Đã gồm", included: true }]
      : [{ label: exam, value: formatCurrency(price) }]),
    ...(serviceFee ? [{ label: "Phí dịch vụ", value: formatCurrency(serviceFee) }] : []),
    ...(bhytDiscount ? [{ label: "Hỗ trợ BHYT", value: `-${formatCurrency(bhytDiscount)}` }] : []),
  ] as { label: string; value: string; included?: boolean }[];
};
