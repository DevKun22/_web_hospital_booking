// Địa chỉ riêng của người dùng trong câu chat. Chỉ nhận khi có đủ hai dấu hiệu: người dùng nói về nơi ở của mình,
// và ngay sau đó là một địa chỉ (số nhà kèm tên đường, hoặc đường, phường, quận...). Nhờ vậy câu hỏi địa chỉ cơ sở,
// "tôi ở xa", "tôi ở 3 ngày" vẫn giữ nguyên.

export const ADDRESS_KIND = "địa chỉ";

/** Bỏ dấu từng ký tự, giữ nguyên độ dài để vị trí khớp với câu gốc. */
const foldInPlace = (value: string) =>
  value.replace(/[^\x00-\x7f]/g, (char) => {
    const plain = char.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[đĐ]/, "d");
    return plain.length === 1 ? plain : char;
  }).toLowerCase();

const words = (value: string) => new Set(value.split(/\s+/));
const ME = "(?:toi|minh|em|anh|chi|chau|con)";
const FAMILY = "(?:(?:bo me|ba me|ong ba|bo|me|ba|ong|vo|chong|con) )?";
const LIVE = "(?:(?:hien tai|hien|dang|van|cung) )*(?:song o|song tai|(?:tam tru|thuong tru|cu tru)(?: o| tai)?|ngu o|ngu tai|tro o|o tai|o|song)";
const OWNER = new RegExp(
  `(?<![a-z0-9])(?:(?:dia chi(?: nha)?|nha|cho o|noi o|que|ho khau)(?: cua)? ${FAMILY}${ME}(?: ${LIVE}| la| tai)?|${FAMILY}${ME} ${LIVE}|(?:nha|cho) (?:o|tai)|nha(?= so)|(?:tai|den|toi|ve) nha|dia chi(?: nha)?(?= ?:))(?![a-z0-9])[\\s:]*`,
  "g",
);
/** "phòng khám mình ở 12 Lê Lợi", "bên em ở đâu": đang nói về cơ sở, không phải nơi ở của người dùng. */
const ABOUT_CLINIC = /(?:phong kham|co so(?: kham)?|benh vien|vien|nha thuoc|ben|phia|kun|bac si)(?: cua)?\s+$/;

const PLACES = [
  "thành phố", "thị trấn", "thị xã", "khu phố", "khu đô thị", "khu dân cư", "chung cư", "tòa nhà", "toà nhà", "căn hộ", "ký túc xá", "kí túc xá",
  "đường", "phố", "hẻm", "ngõ", "ngách", "kiệt", "tổ", "ấp", "thôn", "xóm", "buôn", "phường", "xã", "quận", "huyện", "tỉnh", "tp", "ktx", "kdc", "kđt", "kp", "q", "p",
].map((place) => place.split(" "));
/** Dạng không dấu, chỉ giữ những chữ không lẫn với từ thường ("xa" có thể là xa xôi nên bỏ). */
const PLAIN_PLACES = ["thanh pho", "thi tran", "thi xa", "khu pho", "khu do thi", "khu dan cu", "chung cu", "toa nha", "ky tuc xa", "duong", "hem", "phuong", "quan", "huyen", "tp", "ktx", "kdc", "kp", "q", "p"].map((place) => place.split(" "));
const CITIES = ["tphcm", "hcm", "tp hcm", "ho chi minh", "sai gon", "ha noi", "da nang", "can tho", "hai phong", "binh duong", "dong nai"].map((city) => city.split(" "));

/** Số đứng trước các chữ này là thời gian, số lượng, không phải số nhà. */
const UNITS = words("ngay tuan thang nam gio phut nguoi tuoi km met m cay lan tieng dem dua trieu nghin ngan k dong goi bac mui phan h noi cho benh loai");
const NOT_A_NAME = words("nao khac gan xa dau nay do may kia");
const STOPS = words("thì có còn muốn bị cần cho đến tới đi đặt khám được không nên và rồi ạ nhé nha giờ mai hôm đau sốt ho khó mệt gần xa mà nhưng để vậy tôi mình em bố mẹ con bé vợ chồng bác bs kun xin hỏi ngày sáng chiều tối này phải đúng nếu từ thấy sao");
const PLAIN_STOPS = words("thi muon bi cho den toi dat kham duoc khong va roi nhe gio mai hom dau sot kho met gan ma nhung vay minh em bo me vo chong bac kun xin hoi ngay chieu nay phai neu");

type Token = { word: string; folded: string; start: number; end: number; isWord: boolean; cap: boolean };

const startsWith = (tokens: Token[], at: number, names: string[][], key: "word" | "folded") =>
  names.find((name) => name.every((part, index) => tokens[at + index]?.[key] === part))?.length ?? 0;

const readTokens = (text: string, folded: string): Token[] => {
  const shouting = !/\p{Ll}/u.test(text);
  return [...text.matchAll(/[\p{L}\d]+(?:[/-][\p{L}\d]+)*|[^\s]/gu)].map((match) => {
    const start = match.index;
    const end = start + match[0].length;
    return { word: match[0].toLowerCase(), folded: folded.slice(start, end), start, end, isWord: /[\p{L}\d]/u.test(match[0]), cap: !shouting && /^\p{Lu}/u.test(match[0]) };
  });
};

/** Đọc địa chỉ bắt đầu đúng tại token thứ `from`; trả vị trí kết thúc hoặc null khi đó không phải địa chỉ. */
const readAddress = (tokens: Token[], from: number, plain: boolean): number | null => {
  const placeAt = (at: number) => {
    const size = startsWith(tokens, at, PLACES, "word") || (plain ? startsWith(tokens, at, PLAIN_PLACES, "folded") : 0) || (/^[qp]\d{1,2}$/.test(tokens[at]?.folded ?? "") ? 1 : 0);
    if (!size || /\d/.test(tokens[at].word)) return size;
    const name = tokens[at + size]?.word === "." ? at + size + 1 : at + size;
    return tokens[name]?.isWord && !NOT_A_NAME.has(tokens[name].folded) ? name - at : 0;
  };
  const stopsAt = (token: Token) => !token.cap && (STOPS.has(token.word) || (plain && PLAIN_STOPS.has(token.folded)));
  const isHouse = (at: number) => /^\d{1,5}[a-z]{0,2}(?:[/-]\d{1,5}[a-z]{0,2})*$/.test(tokens[at]?.folded ?? "");

  const readPart = (start: number, first: boolean): number | null => {
    let at = start;
    let named = false;
    let left = 4;
    const numbered = startsWith(tokens, at, [["số", "nhà"], ["số"], ["so", "nha"], ["so"]], "word");
    if (numbered && isHouse(at + numbered)) at += numbered;
    if (isHouse(at)) {
      const next = tokens[at + 1];
      if (!numbered && (!next?.isWord || /^\d/.test(next.word) || UNITS.has(next.folded) || stopsAt(next))) return null;
      at += 1;
    } else if (!placeAt(at)) {
      const city = startsWith(tokens, at, CITIES, "folded");
      if (city) return first ? null : at + city;
      // Sau dấu phẩy, một cụm viết hoa toàn bộ là tên phường, quận: "12 Lê Lợi, Bến Nghé".
      let end = at;
      while (tokens[end]?.isWord && tokens[end].cap && end - at < 4) end += 1;
      const closed = !tokens[end]?.isWord || stopsAt(tokens[end]);
      return !first && end > at && closed && !["khoa", "bac", "kun", "toi", "goi", "bs"].includes(tokens[at].folded) ? end : null;
    }
    for (;;) {
      const place = placeAt(at);
      if (place) {
        at += place;
        named = /\d/.test(tokens[at - 1]?.word ?? "");
        left = 4;
        continue;
      }
      const token = tokens[at];
      if (!token?.isWord || stopsAt(token) || (left <= 0 && !token.cap)) return at;
      if (named && !token.cap && !/^\d/.test(token.word)) return at;
      named ||= token.cap || /^\d/.test(token.word);
      left -= 1;
      at += 1;
    }
  };

  let end = readPart(from, true);
  if (end === null || end === from) return null;
  while (tokens[end]?.word === "," || tokens[end]?.word === "-") {
    const next = readPart(end + 1, false);
    if (next === null || next === end + 1) break;
    end = next;
  }
  return end;
};

/** Thay địa chỉ riêng bằng nhãn (`text`) và bỏ hẳn cả cụm "nhà tôi ở ..." (`rest`); không có thì trả null. */
export const hideOwnAddress = (message: string): { text: string; rest: string } | null => {
  const source = message.normalize("NFC");
  const folded = foldInPlace(source);
  const plain = !/[^\x00-\x7f]/.test(source);
  const tokens = readTokens(source, folded);
  let text = "";
  let rest = "";
  let copied = 0;
  for (const owner of folded.matchAll(OWNER)) {
    if (owner.index < copied || ABOUT_CLINIC.test(folded.slice(0, owner.index))) continue;
    const bodyStart = owner.index + owner[0].length;
    const from = tokens.findIndex((token) => token.start >= bodyStart);
    const end = from < 0 ? null : readAddress(tokens, from, plain);
    if (end === null) continue;
    text += `${source.slice(copied, tokens[from].start)}[${ADDRESS_KIND}]`;
    rest += `${source.slice(copied, owner.index)} `;
    copied = tokens[end - 1].end;
  }
  return copied ? { text: text + source.slice(copied), rest: rest + source.slice(copied) } : null;
};
