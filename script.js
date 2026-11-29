/*
  永香餅家 — 产品卡片、详情弹窗、关于我们

  思路：
  - 所有内容（饼干、关于我们）都放在 JS data 里，页面从 data 生成。
    之后（Step 3）只要把 data 换成从 Google Sheet 读进来的，其他代码都不用动。
  - 生成 HTML 一律用 createElement + textContent，不用 innerHTML。
    原因：之后 data 来自 Sheet（外部输入），如果有人在 Sheet 里写了
    <script> 之类的东西，textContent 只会当普通文字显示，不会被执行。
*/

// ===== 网站资料（暂时写死，Step 3 换成 Google Sheet 的「資料」分页）=====
// 用 key → value 的形式，跟之后 Sheet 里「欄位 | 內容」两栏一一对应
const siteInfo = {
  aboutParagraphs: [
    "永香餅家，「金鎖匙」商標，一直堅持用傳統手法做餅。招牌馬蹄酥（Beh Teh Soh）外皮層層酥脆，包著香甜的麥芽糖餡，是很多人從小吃到大的味道。",
    "（待補）創立年份、第幾代傳承、店的小故事……",
  ],
  aboutEnglish: "Eng Heang has been baking traditional biscuits under the “Golden Key” brand, best known for our handmade Beh Teh Soh (Heong Peng).",
};

// ===== 饼干资料（暂时写死，Step 3 换成 Sheet 的「產品」分页）=====
// images 填图片路径，最多 3 张：第 1 张当卡片封面，弹窗里会轮播全部
const products = [
  {
    name: "傳統香餅（馬蹄酥）",
    nameEnglish: "Heong Peng / Beh Teh Soh",
    shortName: "馬蹄酥",
    description: "外皮酥脆，內餡麥芽糖香甜，本店招牌。",
    detail: "（待補）可以寫做法、口感、保存期限、一包幾個……",
    price: "0.00",
    unit: "包",
    badge: "招牌",
    images: [],
  },
  {
    name: "香辣蝦米豆沙",
    nameEnglish: "Spicy Shrimp Tau Sar Pneah",
    shortName: "蝦米豆沙",
    description: "香辣蝦米配綿密豆沙，鹹香帶勁。",
    detail: "每盒 250g。（待補）",
    price: "9.00",
    unit: "盒",
    badge: "",
    images: [],
  },
  {
    name: "黑糖餅",
    nameEnglish: "Brown Sugar Biscuit",
    shortName: "黑糖餅",
    description: "黑糖香氣濃郁，甜而不膩。",
    detail: "（待補）",
    price: "0.00",
    unit: "包",
    badge: "",
    images: [],
  },
  {
    name: "合桃酥",
    nameEnglish: "Walnut Cookie",
    shortName: "合桃酥",
    description: "入口即化，傳統古早味。",
    detail: "（待補）",
    price: "0.00",
    unit: "包",
    badge: "",
    images: [],
  },
];

// 占位图最多显示几格（没有照片时，让长辈看得出「这里可以放 3 张」）
const MAX_IMAGES = 3;

// ===== 小工具：建立 element 并设定 class / 文字 =====
function createElement(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text) element.textContent = text;
  return element;
}

// 产品图片：有照片就用 <img>，没有就用「饼」形状的占位
function createProductImage(product, imageSource) {
  if (imageSource) {
    const image = createElement("img", "product-image");
    image.src = imageSource;
    image.alt = product.name;
    image.loading = "lazy"; // 滚到附近才加载，照片多时省流量
    return image;
  }
  const placeholder = createElement("div", "product-image placeholder");
  placeholder.append(createElement("span", "", product.shortName));
  return placeholder;
}

function createPrice(product) {
  const price = createElement("p", "product-price", `RM ${product.price}`);
  price.append(createElement("span", "product-unit", ` / ${product.unit}`));
  return price;
}

// ===== 生成一张卡片（封面固定用第 1 张照片）=====
function createProductCard(product, index) {
  const card = createElement("article", "product-card");

  card.append(createProductImage(product, product.images[0]));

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
  - 鼠标停在照片上时，CSS 用 animation-play-state: paused 让进度条暂停，
    所以「看久一点」完全不用 JS 写暂停逻辑，也不会有 setInterval 忘了清掉的 bug
  - 用户自己点了缩图 → 加上 is-manual，进度条消失，不再自动切（主导权交给他）
  - 系统设定「减少动画」的人：CSS 里把进度条动画关掉，自然就不会轮播
*/
let currentProduct = null;
let currentImageList = [];
let currentImageIndex = 0;

function showImage(imageIndex) {
  currentImageIndex = imageIndex;
  dialogGallery.replaceChildren(
    createProductImage(currentProduct, currentImageList[imageIndex]),
  );
  dialogThumbnails.querySelectorAll(".dialog-thumbnail").forEach((thumbnail, thumbnailIndex) => {
    thumbnail.classList.toggle("is-active", thumbnailIndex === imageIndex);
  });
}

// 进度条跑完 → 下一张；最后一张之后回到第一张（% 取余数）
dialogThumbnails.addEventListener("animationend", (event) => {
  if (event.animationName !== "slide-progress") return;
  showImage((currentImageIndex + 1) % currentImageList.length);
});

function openProductDialog(product) {
  currentProduct = product;
  // 至少显示 MAX_IMAGES 格；没照片的格子用 null 代表占位
  currentImageList = product.images.length > 0
    ? product.images.slice(0, MAX_IMAGES)
    : Array(MAX_IMAGES).fill(null);

  // 每次打开都重建缩图，顺便清掉上一次的 is-manual
  dialogThumbnails.classList.remove("is-manual");
  // 只有 1 张照片就不用轮播
  dialogThumbnails.classList.toggle("is-single", currentImageList.length < 2);

  dialogThumbnails.replaceChildren(
    ...currentImageList.map((imageSource, imageIndex) => {
      const thumbnail = createElement("button", "dialog-thumbnail");
      thumbnail.type = "button";
      thumbnail.setAttribute("aria-label", `第 ${imageIndex + 1} 張照片`);
      thumbnail.append(
        imageSource
          ? createProductImage(product, imageSource)
          : createElement("span", "thumbnail-placeholder", `照片 ${imageIndex + 1}`),
      );
      thumbnail.addEventListener("click", () => {
        dialogThumbnails.classList.add("is-manual");
        showImage(imageIndex);
      });
      return thumbnail;
    }),
  );

  showImage(0);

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

// ===== 把卡片放进页面 =====
const productGrid = document.getElementById("product-grid");

// DocumentFragment：先在内存里组好所有卡片，再一次放进页面，只排版一次
const fragment = document.createDocumentFragment();
products.forEach((product, index) => fragment.append(createProductCard(product, index)));
productGrid.append(fragment);

// Event delegation：只在 grid 上挂一个 listener，不用每张卡各挂一个。
// 整张卡都可以点（长辈不一定会找按钮）
productGrid.addEventListener("click", (event) => {
  const card = event.target.closest(".product-card");
  if (!card) return;
  const index = Number(card.querySelector(".product-open").dataset.index);
  openProductDialog(products[index]);
});

// ===== 关于我们 =====
const aboutContent = document.getElementById("about-content");
aboutContent.replaceChildren(
  ...siteInfo.aboutParagraphs.map((paragraph) => createElement("p", "", paragraph)),
  createElement("p", "about-english", siteInfo.aboutEnglish),
);
