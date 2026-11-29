/*
  永香餅家 — 产品卡片 + 详情弹窗

  思路：
  - 所有饼干资料放在一个 array（products），卡片和弹窗都从这里生成。
    这样 HTML 里不用重复写卡片，之后（Step 3）只要把这个 array
    换成从 Google Sheet 读进来的 data，其他代码都不用动。
  - 生成 HTML 一律用 createElement + textContent，不用 innerHTML。
    原因：之后 data 来自 Sheet（外部输入），如果有人在 Sheet 里写了
    <script> 之类的东西，textContent 只会当普通文字显示，不会被执行。
*/

// ===== 饼干资料（暂时写死，Step 3 换成 Google Sheet）=====
// images 填图片路径，最多放 3 张；空 array 就显示占位图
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
// 把常用的三行合成一行，下面生成卡片时会清爽很多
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

// ===== 生成一张卡片 =====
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
  const price = createElement("p", "product-price", `RM ${product.price}`);
  price.append(createElement("span", "product-unit", ` / ${product.unit}`));

  // 用真正的 <button>：键盘 Tab 得到、读屏软件也知道它能按
  const openButton = createElement("button", "product-open", "看詳情");
  openButton.type = "button";
  openButton.dataset.index = index;

  footer.append(price, openButton);
  info.append(footer);
  card.append(info);

  if (product.badge) {
    card.append(createElement("span", "product-badge", product.badge));
  }
  return card;
}

// ===== 详情弹窗 =====
// 用原生 <dialog>：自带 Esc 关闭、焦点锁在弹窗里、背景遮罩，
// 不用自己写一堆 JS，也不用装 library
const dialog = document.getElementById("product-dialog");
const dialogGallery = dialog.querySelector(".dialog-gallery");
const dialogThumbnails = dialog.querySelector(".dialog-thumbnails");
const dialogInfo = dialog.querySelector(".dialog-info");

function showMainImage(product, imageSource) {
  dialogGallery.replaceChildren(createProductImage(product, imageSource));
}

function openProductDialog(product) {
  // 至少显示 MAX_IMAGES 格；没照片的格子用 null 代表占位
  const imageList = product.images.length > 0
    ? product.images.slice(0, MAX_IMAGES)
    : Array(MAX_IMAGES).fill(null);

  showMainImage(product, imageList[0]);

  // 缩图：点一下换大图
  dialogThumbnails.replaceChildren(
    ...imageList.map((imageSource, imageIndex) => {
      const thumbnail = createElement("button", "dialog-thumbnail");
      thumbnail.type = "button";
      thumbnail.setAttribute("aria-label", `第 ${imageIndex + 1} 張照片`);
      if (imageIndex === 0) thumbnail.classList.add("is-active");
      thumbnail.append(
        imageSource
          ? createProductImage(product, imageSource)
          : createElement("span", "thumbnail-placeholder", `照片 ${imageIndex + 1}`),
      );
      thumbnail.addEventListener("click", () => {
        showMainImage(product, imageSource);
        dialogThumbnails.querySelector(".is-active")?.classList.remove("is-active");
        thumbnail.classList.add("is-active");
      });
      return thumbnail;
    }),
  );

  const price = createElement("p", "product-price", `RM ${product.price}`);
  price.append(createElement("span", "product-unit", ` / ${product.unit}`));

  dialogInfo.replaceChildren(
    createElement("h3", "product-name", product.name),
    createElement("p", "product-name-english", product.nameEnglish),
    createElement("p", "product-description", product.description),
    createElement("p", "dialog-detail", product.detail),
    price,
  );

  dialog.showModal();
}

// 关闭：按「×」按钮，或点弹窗外面的暗色遮罩
dialog.querySelector(".dialog-close").addEventListener("click", () => dialog.close());
dialog.addEventListener("click", (event) => {
  // 点到遮罩时 event.target 是 <dialog> 本身（内容在里面的 .dialog-content）
  if (event.target === dialog) dialog.close();
});

// ===== 把卡片放进页面 =====
const productGrid = document.getElementById("product-grid");

// DocumentFragment：先在内存里组好所有卡片，再一次放进页面，
// 浏览器只需要重新排版一次，比一张一张 append 省
const fragment = document.createDocumentFragment();
products.forEach((product, index) => fragment.append(createProductCard(product, index)));
productGrid.append(fragment);

// Event delegation：只在 grid 上挂一个 listener，不用每张卡各挂一个。
// 整张卡都可以点（长辈不一定会找按钮），点到哪里都往上找 .product-card
productGrid.addEventListener("click", (event) => {
  const card = event.target.closest(".product-card");
  if (!card) return;
  const index = Number(card.querySelector(".product-open").dataset.index);
  openProductDialog(products[index]);
});
