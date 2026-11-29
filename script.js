/*
  永香餅家 — 产品卡片、详情弹窗、关于我们

  思路：
  - 资料全部来自 Google Sheet（sheet.js 负责读和整理），这里只管「显示」。
  - 生成 HTML 一律用 createElement + textContent，不用 innerHTML。
    原因：data 来自 Sheet（外部输入），如果有人在 Sheet 里写了
    <script> 之类的东西，textContent 只会当普通文字显示，不会被执行。
*/
import { loadSiteData, photoUrl } from "./sheet.js";

// 没有照片时显示几格占位，让长辈知道「这里可以放照片」
// （有照片时就是有几张显示几张，没有上限）
const PLACEHOLDER_COUNT = 3;

// 用户在系统设定里关掉动画的话，缩图横条也不要「滑」过去，直接跳
const prefersReducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

// 不同地方要的照片宽度（px）。大约是显示尺寸的 2 倍，手机高解析萤幕才清楚
const PHOTO_WIDTH = {
  card: 800,
  thumbnail: 300,
  dialog: 1600,
};

// Sheet 读进来的产品，点卡片时用 index 找回来
let products = [];

// ===== 小工具：建立 element 并设定 class / 文字 =====
function createElement(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text) element.textContent = text;
  return element;
}

// 没照片（或照片载入失败）时的「饼」形占位
function createPlaceholder(product) {
  const placeholder = createElement("div", "product-image placeholder");
  placeholder.append(createElement("span", "", product.shortName));
  return placeholder;
}

/*
  卡片 / 缩图用的照片：object-fit: cover 裁成固定比例。
  横的竖的都裁成一样大小，排在一起才整齐。
*/
function createCoverPhoto(product, photo, width) {
  if (!photo) return createPlaceholder(product);

  const image = createElement("img", "product-image");
  image.src = photoUrl(photo, width);
  image.alt = product.name;
  image.loading = "lazy"; // 滚到附近才载入，省流量
  // 照片坏掉（例如 Drive 没开分享）→ 换成占位，不要显示一个破图 icon
  image.addEventListener("error", () => image.replaceWith(createPlaceholder(product)), { once: true });
  return image;
}

/*
  详情大图：要看到「完整」照片，不能裁。
  做法：同一张照片放两层 ——
  - 底层：放大 + 模糊，铺满整个框（当背景）
  - 上层：object-fit: contain，完整显示
  这样竖的照片两边不会是死板的空白，而是同色系的模糊背景。
  两层是同一个网址，浏览器只会下载一次。
*/
function createFullPhoto(product, photo) {
  if (!photo) return createPlaceholder(product);

  const url = photoUrl(photo, PHOTO_WIDTH.dialog);
  const frame = createElement("div", "product-image photo-frame");

  const backdrop = createElement("img", "photo-backdrop");
  backdrop.src = url;
  backdrop.alt = ""; // 纯装饰，读屏软件跳过

  const image = createElement("img", "photo-full");
  image.src = url;
  image.alt = product.name;
  image.addEventListener("error", () => frame.replaceWith(createPlaceholder(product)), { once: true });

  frame.append(backdrop, image);
  return frame;
}

function createPrice(product) {
  // 价格没填就不显示（例如「請詢問」的商品）
  if (!product.price) return createElement("p", "product-price");
  const price = createElement("p", "product-price", `RM ${product.price}`);
  if (product.unit) {
    price.append(createElement("span", "product-unit", ` / ${product.unit}`));
  }
  return price;
}

// ===== 生成一张卡片（封面固定用第 1 张照片）=====
function createProductCard(product, index) {
  const card = createElement("article", "product-card");

  card.append(createCoverPhoto(product, product.photos[0], PHOTO_WIDTH.card));

  const info = createElement("div", "product-info");
  info.append(
    createElement("h3", "product-name", product.name),
    createElement("p", "product-name-english", product.nameEnglish),
    createElement("p", "product-description", product.description),
  );

  const footer = createElement("div", "product-footer");
  // 用真正的 <button>：键盘 Tab 得到、读屏软件也知道它能按
  const openButton = createElement("button", "product-open", "看詳情");
  openButton.type = "button";
  openButton.dataset.index = index;

  footer.append(createPrice(product), openButton);
  info.append(footer);
  card.append(info);

  if (product.badge) {
    card.append(createElement("span", "product-badge", product.badge));
  }
  return card;
}

// ===== 详情弹窗 =====
// 用原生 <dialog>：自带 Esc 关闭、焦点锁在弹窗里、背景遮罩
const dialog = document.getElementById("product-dialog");
const dialogGallery = dialog.querySelector(".dialog-gallery");
const dialogThumbnails = dialog.querySelector(".dialog-thumbnails");
const dialogInfo = dialog.querySelector(".dialog-info");

/*
  照片自动轮播 —— 「计时器」其实是 CSS 动画：
  - 当前缩图底部有一条进度条，用 CSS animation 从 0 长到满（6 秒）
  - 进度条跑完会触发 animationend → JS 切到下一张
  - 有鼠标的设备：停在照片上时 CSS 让进度条暂停
  - 用户自己点了缩图 → 加上 is-manual，进度条消失，不再自动切（主导权交给他）
  - 系统设定「减少动画」的人：CSS 里把进度条动画关掉，自然就不会轮播
*/
let currentProduct = null;
let currentPhotoList = [];
let currentPhotoIndex = 0;

function showPhoto(photoIndex) {
  currentPhotoIndex = photoIndex;
  dialogGallery.replaceChildren(createFullPhoto(currentProduct, currentPhotoList[photoIndex]));
  const thumbnails = dialogThumbnails.querySelectorAll(".dialog-thumbnail");
  thumbnails.forEach((thumbnail, thumbnailIndex) => {
    thumbnail.classList.toggle("is-active", thumbnailIndex === photoIndex);
  });

  /*
    超过 3 张时缩图是一条可以横滑的横条，轮播切到看不到的那张时，
    把横条滑过去，让当前那格（有红色进度条的）置中。
    不用 scrollIntoView 的原因：它可能顺便把整个页面/弹窗上下滚动，
    scrollTo 只动横条自己，比较可控。
  */
  const activeThumbnail = thumbnails[photoIndex];
  dialogThumbnails.scrollTo({
    left: activeThumbnail.offsetLeft - (dialogThumbnails.clientWidth - activeThumbnail.offsetWidth) / 2,
    behavior: prefersReducedMotion.matches ? "auto" : "smooth",
  });
}

// 进度条跑完 → 下一张；最后一张之后回到第一张（% 取余数）
dialogThumbnails.addEventListener("animationend", (event) => {
  if (event.animationName !== "slide-progress") return;
  showPhoto((currentPhotoIndex + 1) % currentPhotoList.length);
});

function openProductDialog(product) {
  currentProduct = product;
  // 没照片的话放 PLACEHOLDER_COUNT 个 null，显示成占位格
  currentPhotoList = product.photos.length > 0
    ? product.photos
    : Array(PLACEHOLDER_COUNT).fill(null);

  // 预先载入所有大图：轮播切过去时照片已经在 cache 里，不会出现空白
  currentPhotoList.forEach((photo) => {
    if (photo) new Image().src = photoUrl(photo, PHOTO_WIDTH.dialog);
  });

  // 每次打开都重建缩图，顺便清掉上一次的 is-manual
  dialogThumbnails.classList.remove("is-manual");
  // 只有 1 张照片就不用轮播
  dialogThumbnails.classList.toggle("is-single", currentPhotoList.length < 2);

  dialogThumbnails.replaceChildren(
    ...currentPhotoList.map((photo, photoIndex) => {
      const thumbnail = createElement("button", "dialog-thumbnail");
      thumbnail.type = "button";
      thumbnail.setAttribute("aria-label", `第 ${photoIndex + 1} 張照片`);
      thumbnail.append(
        photo
          ? createCoverPhoto(product, photo, PHOTO_WIDTH.thumbnail)
          : createElement("span", "thumbnail-placeholder", `照片 ${photoIndex + 1}`),
      );
      thumbnail.addEventListener("click", () => {
        dialogThumbnails.classList.add("is-manual");
        showPhoto(photoIndex);
      });
      return thumbnail;
    }),
  );

  // 上一个产品可能把横条滑到很右边，换产品时归零
  dialogThumbnails.scrollLeft = 0;
  showPhoto(0);

  dialogInfo.replaceChildren(
    createElement("h3", "product-name", product.name),
    createElement("p", "product-name-english", product.nameEnglish),
    createElement("p", "product-description", product.description),
    createElement("p", "dialog-detail", product.detail),
    createPrice(product),
  );

  dialog.showModal();
}

// 关闭：按「×」按钮，或点弹窗外面的暗色遮罩
// （弹窗关闭后是 display: none，CSS 动画会自己停，不用另外停轮播）
dialog.querySelector(".dialog-close").addEventListener("click", () => dialog.close());
dialog.addEventListener("click", (event) => {
  // 点到遮罩时 event.target 是 <dialog> 本身（内容在里面的 .dialog-content）
  if (event.target === dialog) dialog.close();
});

// ===== 把卡片放进页面：分成「季節限定」和「本店餅食」两区 =====
const productGrid = document.getElementById("product-grid");
const seasonGrid = document.getElementById("season-grid");
const seasonSection = document.getElementById("season");

function renderProducts() {
  // DocumentFragment：先在内存里组好所有卡片，再一次放进页面，只排版一次
  const regularCards = document.createDocumentFragment();
  const seasonCards = document.createDocumentFragment();

  products.forEach((product, index) => {
    if (!product.visible) return; // 没打勾 = 下架，直接跳过
    // index 用的是 products 里的原始位置，点卡片时才找得回同一笔 data
    const card = createProductCard(product, index);
    if (product.category === "季節") {
      seasonCards.append(card);
    } else {
      regularCards.append(card);
    }
  });

  // 没有季节商品 → 整个区块藏起来，不会留一个空标题
  // （要在 append 之前检查：append 之后 fragment 就被清空了）
  seasonSection.hidden = seasonCards.childElementCount === 0;
  seasonGrid.replaceChildren(seasonCards);
  productGrid.replaceChildren(regularCards);
}

// Event delegation：在两区共同的外层 <main> 挂一个 listener 就好，
// 不用每张卡各挂一个。整张卡都可以点（长辈不一定会找按钮）
document.querySelector("main").addEventListener("click", (event) => {
  const card = event.target.closest(".product-card");
  if (!card) return;
  const index = Number(card.querySelector(".product-open").dataset.index);
  openProductDialog(products[index]);
});

// ===== 网站资料：关于我们、季节区标题 =====
function renderSiteInfo(siteInfo) {
  document.getElementById("about-content").replaceChildren(
    ...siteInfo.aboutParagraphs.map((paragraph) => createElement("p", "", paragraph)),
    createElement("p", "about-english", siteInfo.aboutEnglish),
  );
  document.getElementById("season-title").textContent = siteInfo.seasonTitle;
  document.getElementById("season-title-english").textContent = siteInfo.seasonTitleEnglish;
  document.getElementById("season-note").textContent = siteInfo.seasonNote;
}

// ===== 启动：读 Sheet → 显示 =====
async function init() {
  productGrid.replaceChildren(createElement("p", "status-message", "載入中……"));
  try {
    const { products: loadedProducts, siteInfo } = await loadSiteData();
    products = loadedProducts;
    renderProducts();
    renderSiteInfo(siteInfo);
  } catch (error) {
    // 网路断了、Sheet 网址错了……给客人看简单的话，详细原因留在 console 给我们 debug
    console.error(error);
    productGrid.replaceChildren(
      createElement("p", "status-message", "暫時無法載入資料，請稍後再重新整理頁面。"),
    );
  }
}

init();
