/*
  sheet.js — 从 Google Sheet 读资料，整理成网站要用的格式

  流程：Google Sheet「發佈到網路」→ 每个分页一个 CSV 网址 → fetch → 解析 → 整理成 object

  这里是「边界」：资料是长辈手打的，可能多空格、少填、填错格式，
  所以在这里把所有清理和检查做完，script.js 拿到的就是干净的 data，不用再到处检查。
*/

// ===== 设定：Sheet 的 CSV 网址 =====
// 「檔案 → 共用 → 發佈到網路」得到的网址，每个分页一个（gid 就是分页的编号）。
// 想离线测试时，可以暂时换回 "sheet-template/products.csv" 之类的本地模板。
const SHEET_BASE =
  "https://docs.google.com/spreadsheets/d/e/2PACX-1vRwlHFdqfI_-RjN6zsD1akzVhnak62c55HCmRwHGsXIx76THJkgIfx8cjLNyQ06PdKANpimUl74chlp/pub";

const SHEET_URLS = {
  products: `${SHEET_BASE}?gid=0&single=true&output=csv`,       // 「產品」分页
  info: `${SHEET_BASE}?gid=2034633906&single=true&output=csv`,   // 「資料」分页
};

// ===== CSV 解析 =====
/*
  为什么不直接 split(",")：
  长辈的介绍里可能有逗号、换行、引号，CSV 会用 "..." 把这种格子包起来，
  里面的 " 写成 ""。split 会把这些全部切坏，所以要一个字一个字读。
  （也可以用 PapaParse 这种 library，但规则就这几条，自己写 20 行就够，还能学到东西）
*/
export function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let inQuotes = false;

  // 去掉开头的 BOM（有些工具存 UTF-8 时会加一个看不见的字元）
  const content = text.replace(/^﻿/, "");

  for (let index = 0; index < content.length; index++) {
    const char = content[index];

    if (inQuotes) {
      if (char === '"' && content[index + 1] === '"') {
        field += '"';        // "" = 格子里真正的一个引号
        index++;
      } else if (char === '"') {
        inQuotes = false;    // 引号结束
      } else {
        field += char;       // 引号里的逗号、换行都当普通字
      }
    } else if (char === '"') {
      inQuotes = true;
    } else if (char === ",") {
      row.push(field);
      field = "";
    } else if (char === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else if (char !== "\r") { // Windows 换行是 \r\n，\r 直接丢掉
      field += char;
    }
  }

  // 最后一行如果没有换行结尾，也要收进来
  if (field !== "" || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

// 第一行当标题，其余每行变成 { 標題: 值 } 的 object，方便用中文栏名取值
function rowsToObjects(rows) {
  const [header = [], ...dataRows] = rows;
  const keys = header.map((key) => key.trim());
  return dataRows.map((row) =>
    Object.fromEntries(keys.map((key, index) => [key, (row[index] ?? "").trim()])),
  );
}

async function fetchCsvObjects(url, requiredColumn) {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`讀取失敗 (${response.status})：${url}`);
  }
  const objects = rowsToObjects(parseCsv(await response.text()));

  // 网址贴错（例如贴成 Sheet 的编辑页面）会拿到一整页 HTML，
  // 检查一下必要的栏位在不在，早点发现问题
  if (objects.length > 0 && !(requiredColumn in objects[0])) {
    throw new Error(`找不到「${requiredColumn}」欄位，網址是不是貼錯了？${url}`);
  }
  return objects;
}

// ===== 照片 =====
/*
  照片格子可以填三种东西：
  1. Google Drive 分享连结 → 拿出文件 ID，之后用缩图网址按尺寸拿图
  2. https:// 开头的其他图片网址 → 直接用
  3. 文件名（例如 mahtisu-1.webp）→ 读 repo 的 images/ 资料夹
  其他看不懂的就忽略，显示占位图。
*/

// Drive 连结常见两种：.../file/d/<ID>/view 和 ...open?id=<ID>
const DRIVE_ID_PATTERN = /(?:\/d\/|[?&]id=)([\w-]{20,})/;
// 文件名只允许英文、数字、- _ .，避免有人填 ../ 之类的路径跑到别的地方
const FILE_NAME_PATTERN = /^[\w-]+(\.[\w]+)?$/;

function parsePhotoCell(cell) {
  if (!cell) return null;

  if (/^https:\/\/(drive|docs)\.google\.com\//.test(cell)) {
    const match = cell.match(DRIVE_ID_PATTERN);
    return match ? { driveId: match[1] } : null;
  }
  // 只接受 https：http 在 GitHub Pages（https）上会被浏览器挡掉
  if (cell.startsWith("https://")) return { url: cell };
  if (FILE_NAME_PATTERN.test(cell)) return { fileName: cell };

  console.warn("看不懂的照片格子，已略過：", cell);
  return null;
}

/*
  把照片变成网址，width 是想要的宽度（px）。
  Drive 的 thumbnail 网址可以指定尺寸：卡片拿小图、详情拿大图，
  原图可能好几 MB，这样手机流量省很多，也快很多。
  ⚠️ 这个网址 Google 没有正式公开说明，万一哪天失效，只要改这里。
*/
export function photoUrl(photo, width) {
  if (photo.driveId) return `https://drive.google.com/thumbnail?id=${photo.driveId}&sz=w${width}`;
  if (photo.url) return photo.url;
  return `images/${photo.fileName}`;
}

// ===== 整理成网站用的格式 =====

// 价格：填数字就统一成两位小数（9 → 9.00）；填「時價」之类的文字就照原样
function formatPrice(value) {
  if (value === "") return "";
  const number = Number(value.replace(/^RM\s*/i, ""));
  return Number.isFinite(number) ? number.toFixed(2) : value;
}

function toProduct(row) {
  return {
    // Sheet 的 checkbox 发布成 CSV 后是 TRUE / FALSE
    visible: (row["顯示"] ?? "").toUpperCase() === "TRUE",
    // 只认「季節」，其他（包括空白、打错字）都当常年，比较不会让商品消失
    category: row["分類"] === "季節" ? "季節" : "常年",
    name: row["名稱"],
    nameEnglish: row["英文名"] ?? "",
    // 简称是放在占位饼上的字，没填就用名称
    shortName: row["簡稱"] || row["名稱"],
    description: row["簡介"] ?? "",
    detail: row["詳細介紹"] ?? "",
    price: formatPrice(row["價格"] ?? ""),
    unit: row["單位"] ?? "",
    badge: row["標籤"] ?? "",
    photos: readPhotoColumns(row),
  };
}

/*
  照片栏位「有几栏读几栏」：找出所有「照片 + 数字」的栏位，按数字排好。
  以后在 Sheet 加「照片4」「照片5」……都不用改代码；空格子会被 filter 掉。
  （跟「關於我們1、2、3」是同一个思路）
*/
function readPhotoColumns(row) {
  return Object.keys(row)
    .filter((key) => /^照片\d+$/.test(key))
    .sort((keyA, keyB) => parseInt(keyA.slice(2)) - parseInt(keyB.slice(2)))
    .map((key) => parsePhotoCell(row[key]))
    .filter(Boolean);
}

function toSiteInfo(rows) {
  // 「資料」分页是两栏：欄位 | 內容 → 变成 Map 方便查
  const info = new Map(rows.map((row) => [row["欄位"], row["內容"] ?? ""]));

  // 关于我们的段落：所有「關於我們 + 数字」的格子，按数字排好，空的不要
  // 这样长辈想多写一段，只要多加一行「關於我們4」
  const aboutParagraphs = [...info.entries()]
    .filter(([key, value]) => /^關於我們\d+$/.test(key) && value)
    .sort(([keyA], [keyB]) => parseInt(keyA.slice(4)) - parseInt(keyB.slice(4)))
    .map(([, value]) => value);

  return {
    aboutParagraphs,
    aboutEnglish: info.get("關於我們英文") ?? "",
    seasonTitle: info.get("季節標題") ?? "",
    seasonTitleEnglish: info.get("季節英文標題") ?? "",
    seasonNote: info.get("季節介紹") ?? "",
  };
}

export async function loadSiteData() {
  // 两个分页同时下载，不用等一个完才开始下一个
  const [productRows, infoRows] = await Promise.all([
    fetchCsvObjects(SHEET_URLS.products, "名稱"),
    fetchCsvObjects(SHEET_URLS.info, "欄位"),
  ]);

  return {
    // 名称空白的行（例如长辈多拉了几行空白）直接略过
    products: productRows.filter((row) => row["名稱"]).map(toProduct),
    siteInfo: toSiteInfo(infoRows),
  };
}
