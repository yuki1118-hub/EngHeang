# 永香餅家 Eng Heang

家里饼家的展示网站。纯 HTML / CSS / JS，放在 GitHub Pages 上；
饼干资料放在 Google Sheet，长辈直接在 Sheet 里改，网站会自动更新。

## 怎么跑（本地）

ES module + `fetch` 需要用 http server 打开，直接双击 `index.html` 会读不到资料。

```powershell
python -m http.server 5500 --directory C:\Users\lyncoll\Documents\GitHub\EngHeang
```

然后打开 http://localhost:5500

## 文件结构

```
EngHeang/
├── index.html          页面结构（招牌、季節限定、本店餅食、關於我們、详情弹窗）
├── style.css           全部样式；颜色在最上面的 :root 变量
├── script.js           显示：卡片、详情弹窗 + 照片轮播、关于我们
├── sheet.js            资料：读 Sheet CSV → 解析 → 清理成干净的 data
├── images/logo.svg     金鎖匙 logo（SVG 重画）
└── sheet-template/     Google Sheet 的模板，第一次建 Sheet 时汇入用
    ├── products.csv    →「產品」分页
    └── info.csv        →「資料」分页
```

## 关键设计思路

- **资料和显示分开**：`sheet.js` 负责「边界」（外部资料的清理、检查），
  `script.js` 拿到的都是干净 data，只管显示。
- **不用 innerHTML**：Sheet 内容是外部输入，一律用 `textContent`，避免 HTML 注入。
- **季節限定**：产品「分類」填「季節」就进季节区；没有季节商品时整个区块自动隐藏。
- **照片**：Drive 连结会被换成 Drive 缩图网址，卡片拿 800px、详情拿 1600px，
  手机不用下载好几 MB 的原图。详情里用「完整照片 + 模糊背景」，横竖照片都好看。
- **轮播计时器 = CSS 动画**：进度条跑完触发 `animationend` 才切下一张；
  有鼠标的设备 hover 暂停，手动点缩图就停止自动切。

## 设定 Google Sheet（第一次）

1. 新建一个 Google Sheet，例如「永香餅家網站資料」
2. **檔案 → 匯入 → 上傳** `sheet-template/products.csv`，选「插入新工作表」，分页改名「產品」
3. 同样汇入 `sheet-template/info.csv`，分页改名「資料」；删掉空的「工作表1」
4. 「產品」分页：选取 A 栏（顯示）的资料格 → **插入 → 核取方塊**，TRUE 会自动变成打勾
5. **檔案 → 共用 → 發佈到網路**：
   - 选「產品」分页、格式选「逗號分隔值 (.csv)」→ 發佈 → 复制网址
   - 再选「資料」分页做一次 → 复制网址
6. 把两个网址填进 `sheet.js` 最上面的 `SHEET_URLS`

> ⚠️ 發佈到網路 = 任何人都看得到这两个分页，不要在同一个 Sheet 放私人资料。
> 改完 Sheet 后，网站大约 5 分钟内更新（Google 那边有 cache）。

## Google Drive 结构

```
📁 永香餅家網站              ← 共用给长辈（编辑者）
├── 📊 永香餅家網站資料       ← Sheet（已發佈到網路，网站读这里）
└── 📁 照片                  ← 分享设成「知道連結的任何人：檢視者」
    ├── 馬蹄酥-1.jpg
    ├── 馬蹄酥-2.jpg
    └── ...
```

- 只有「照片」资料夹要开「知道連結的任何人」，放进去的照片会自动继承这个设定
- Sheet 本身**不用**开连结分享：「發佈到網路」已经让网站读得到，开了反而谁都能改
- 照片用「产品-编号」命名，以后要找比较方便（网站本身不看文件名，只看连结）

## 长辈怎么用

| 想做的事 | 在 Sheet 里 |
|---|---|
| 改价格、介绍 | 直接改那一格 |
| 下架 / 上架 | 取消 / 打勾「顯示」 |
| 中秋月饼上架 | 「分類」填 季節，打勾；「資料」改季節標題 |
| 换照片 | 照片传到共享 Drive 资料夹 → 复制连结 → 贴到「照片1~3」 |
| 关于我们多一段 | 「資料」多加一行 `關於我們4` |

**照片注意**：Drive 资料夹的分享要设成「知道連結的任何人都能查看」，不然网站读不到（会显示占位图）。
