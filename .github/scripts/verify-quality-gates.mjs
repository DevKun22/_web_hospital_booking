import { pathToFileURL } from "node:url";

// Chặn kết quả xanh khi bước xác định thay đổi lỗi hoặc job bắt buộc bị bỏ qua.
export function checkQualityGates(needs) {
  const failures = [];
  for (const name of ["changes", "guard"]) {
    if (needs?.[name]?.result !== "success") {
      failures.push(`${name}: phải thành công, nhận ${needs?.[name]?.result ?? "thiếu"}`);
    }
  }
  for (const name of ["backend", "frontend", "mobile"]) {
    const selected = needs?.changes?.outputs?.[name];
    const result = needs?.[name]?.result;
    if (selected !== "true" && selected !== "false") {
      failures.push(`${name}: thiếu hoặc sai cờ xác định thay đổi`);
    } else if (result !== "success" && !(selected === "false" && result === "skipped")) {
      failures.push(`${name}: ${result ?? "thiếu"} (cần chạy: ${selected})`);
    }
  }
  return failures;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const needs = JSON.parse(process.env.NEEDS_JSON ?? "");
    const failures = checkQualityGates(needs);
    console.log(JSON.stringify(needs, null, 2));
    if (failures.length) {
      console.error(failures.join("\n"));
      process.exitCode = 1;
    }
  } catch {
    console.error("Không đọc được kết quả các job CI");
    process.exitCode = 1;
  }
}

