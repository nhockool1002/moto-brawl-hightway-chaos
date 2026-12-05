# MOTO BRAWL 3D — Tài liệu kỹ thuật

Tài liệu này mô tả cách mã nguồn được tổ chức, cách build, cách mô hình 3D được xử lý và nạp, và các quy ước cần biết khi sửa game. Trạng thái tương ứng bản **v92**.

## 1. Tổng quan

- Game chạy hoàn toàn phía trình duyệt, không có backend. Tiến trình người chơi lưu bằng `localStorage`.
- Thư viện: [three.js](https://threejs.org) r0.184. Không dùng framework giao diện; HUD và menu là HTML/CSS thuần trong `src/index.html`.
- Công cụ build: [esbuild](https://esbuild.github.io) gộp `src/main.js` thành một file `dist/game.js`.
- Bản chạy được nằm trọn trong `dist/`: `index.html`, `game.js`, và các file mô hình `*.js`.

## 2. Build và chạy

```sh
npm install
npm run build     # sh build.sh
npm run serve     # http://127.0.0.1:5188
```

`build.sh` làm hai việc:

1. Gộp và nén `src/main.js` → `dist/game.js`, kèm hằng số `BUILD_ID` (dạng `MMDDhhmm`).
2. Sao `src/index.html` → `dist/index.html`, thay `__BUILD__` bằng số build để trình duyệt không dùng lại `game.js` cũ (`game.js?b=…`).

Góc dưới phải của menu hiện dòng trạng thái, ví dụ `v55 · 12041747 · HD · mô hình 51/51`. Nếu có mô hình không nạp được, dòng này ghi `LỖI n: tên file`.

Thêm `?debug` vào địa chỉ để bật các hook thử nghiệm (`window.__moto`, khung FPS, `preserveDrawingBuffer`).

## 3. Cấu trúc thư mục

```
src/
  main.js       vòng lặp game, vật lý, AI, cảnh sát, giao thông, cửa hàng, kho đồ, nạp mô hình, cheat
  world.js      dựng bản đồ: mặt đường, vỉa hè, nhà, cây, cầu, sông, công trường, biển báo
  track.js      hình học đường đua, cao độ, tìm vị trí đặt cầu
  weather.js    thời tiết, mây, chim, cầu vồng, tuyết, máy bay bay ngang
  models.js     các hình dựng bằng mã (xe mặc định, người chạy, xe cảnh sát cũ, đồ vật)
  maps.js       dữ liệu: bản đồ, xe, nhân vật, vũ khí, nâng cấp, vật phẩm, màu sơn, cúp
  textures.js   texture sinh bằng canvas (biển hiệu, mặt tiền nhà, mặt đất)
  crowd.js      đám đông dựng bằng instancing (dự phòng khi chưa có mô hình nhân vật)
  i18n.js       bản dịch VI / EN / JA / LO
  *img.js       ảnh nhúng dạng data URI cho các "tấm phẳng" (hổ, cây, cây thông Noel)
  index.html    HUD, menu, CSS
dist/           bản build + mô hình
  hd/           bộ mô hình nét cao (chỉ dùng trên máy tính)
tools/glb/      script gltf-transform để giảm lưới và nén texture
tools/test/     máy chủ thử có CSP, script dựng ảnh mô hình
locales/        file JSON bản dịch (xuất từ i18n.js)
```

## 4. Mô hình 3D

### 4.1 Định dạng trong `dist/`

Mỗi mô hình là **một file `.js`** gán nội dung glTF (JSON, buffer và ảnh nhúng base64) vào một biến toàn cục:

```js
(self.__MDL = self.__MDL || {})["v_taxi"] = { "asset": {...}, "buffers": [...], ... };
```

Game nạp bằng thẻ `<script>` rồi đưa dữ liệu cho `GLTFLoader.parse()`. Lý do không dùng `.glb` hay `fetch()`:

- Trang artifact của Claude chỉ phục vụ một số loại file và chặn `fetch()` tới địa chỉ `data:`/`blob:`. `GLTFLoader` lại dùng `fetch()` để đọc buffer và ảnh nhúng.
- `main.js` vì vậy bọc `fetch` (giải mã `data:` tại chỗ, trả lại `Blob` đã ghi nhớ cho `blob:`) và nạp file bằng thẻ script — kiểu request mọi máy chủ đều cho phép.

Nếu chạy ở máy chủ thường (Vercel, GitHub Pages…), cách này vẫn hoạt động; không cần đổi.

### 4.2 Bộ nạp `GL.load(url, ok, _, bad, bg)`

Có hai lớp mô hình:

- **Thiết yếu** (không truyền `bg`): giữ màn hình tải đầu tiên. Gồm xe và nhân vật của người chơi, nhân vật đối thủ, và mỗi loại ô tô một mẫu nhẹ nhất (`VEH_FIRST`). Luôn nạp bản thường, không thử bản HD. Tổng khoảng 5 MB.
- **Nền** (`bg` là `true` hoặc một số ưu tiên): xếp vào hàng đợi `bgQ`, nạp hai file một lúc sau khi menu hiện (`bgStart()`), số nhỏ đi trước: 1 xe cảnh sát, 2 người đi bộ và xe thang, 4 ô tô, 6 các file nặng nhất. Mô hình về lúc nào thì xuất hiện trong game lúc đó.

Ngoài ra:

- Với tên bắt đầu bằng `v_` hoặc `p<số>`, mô hình nền thử `hd/<tên>.js` trước (khi không phải máy cảm ứng và đồ hoạ không đặt "Thường"), không có thì dùng bản thường.
- Xe trong cửa hàng (`b_*`) và nhân vật (`r_*`) nạp **khi cần** (`needGlb`, `needRid`): lúc được chọn hoặc lúc mở xem trước.
- Máy bay nạp ở lượt bay đầu tiên (`needPlanes`).
- Dòng trạng thái đếm cả hai lớp và ghi `(đang tải nền)` khi hàng đợi chưa xong.

### 4.3 Tiền tố tên file

| Tiền tố | Nội dung | Nạp lúc |
|---|---|---|
| `v_*` | ô tô, xe buýt, xe tải, xe cảnh sát, máy bay, xe thang | 7 mẫu lúc mở game, còn lại tải nền; máy bay khi có lượt bay |
| `p0`–`p11` | người đi bộ, người chạy bộ, người cổ vũ | tải nền |
| `b_*` | xe máy bán trong cửa hàng | khi chọn / xem trước |
| `r_*` | nhân vật tay đua (người chơi và đối thủ) | khi chọn / xem trước |
| `bike`, `bike2` | hai xe 3D đời đầu | khi chọn |

### 4.4 Xử lý lúc nạp (trong `main.js`)

- `bakeSkins(root)` — mô hình xe có xương được "đóng băng" thành lưới thường. Bản sao của `SkinnedMesh` vẫn trỏ về xương của bản gốc nên sẽ vẽ sai chỗ.
- `mergeByMaterial(root)` — gộp mọi phần cùng vật liệu thành một lưới, đổi toạ độ sang `Float32` và tính lại pháp tuyến. Một xe 200 phần rời còn vài lượt vẽ. Bước này luôn dựng lại hình, vì có file dùng chung một kho đỉnh cho nhiều phần.
- `meshBox(root)` — khung bao chỉ tính trên lưới thật sự được vẽ.
- `prepModel(g, len)` — dùng cho xe trên đường. `FITL[tên]` là chiều dài thật (mét) cho các mô hình không dùng đơn vị mét; **số âm** nghĩa là mô hình quay ngược, cần xoay 180°. Kết quả luôn hướng về −z (chiều chạy).
- `fitModel(g, size, yaw, tall)` — dùng cho xe máy; `GLB[id]` giữ `yaw` và chiều dài.
- Máy bay: bảng `PLANES` gồm `[file, kích thước, góc xoay]`, mũi phải hướng +z.

### 4.5 Quy trình đưa một GLB mới vào

```sh
cd tools/glb            # cần: npm i @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer sharp
TS=256 node veh5.mjs in.glb out.glb 14000 0.03    # xe: gộp, giảm còn ~14k tam giác, texture 256
node chr.mjs in.glb out.glb 0.035 0.01            # nhân vật có xương (~10k tam giác, texture 512)
node tojson.mjs out.glb out.json                  # glTF JSON nhúng base64
# bọc thành file .js:
python3 -c "import json;t=open('out.json').read();open('../../dist/v_new.js','w').write('(self.__MDL=self.__MDL||{})[\"v_new\"]='+t+';\n')"
```

Sau đó khai báo trong mã:

- Xe trên đường: thêm tên vào `VEH` (theo loại `suv`, `van`, `bus`, `truck`, `hatch`…) và chiều dài vào `FITL` nếu cần.
- Xe máy: thêm vào `BIKES` (`maps.js`), `GLB` và, nếu tư thế ngồi khác, `RPOSE` (`main.js`).
- Nhân vật: thêm vào `CHARS` (`maps.js`); file phải tên `r_<id>.js`.

Các script chính: `veh5.mjs` (xe nhiều phần, gộp vật liệu màu trơn), `bike.mjs` (xe máy), `chr.mjs` / `chrn.mjs` (nhân vật; bản `n` bỏ pháp tuyến để gộp đường nối), `rmn.mjs` (gỡ node theo tên), `mb.mjs` (liệt kê khung bao từng phần), `insp.mjs`, `sk.mjs` (xem xương và hoạt ảnh).

### 4.6 Tấm phẳng thay mô hình nặng

Hổ, 8 loại cây và cây thông Noel có mô hình gốc quá nặng (tới 800 nghìn tam giác), nên được dựng thành ảnh từ vài góc rồi vẽ trên các tấm phẳng bắt chéo. Ảnh nằm trong `src/tigerimg.js`, `treeimg.js`, `xmasimg.js`. `tools/test/imp.js` là trang dựng ảnh (bàn chụp trực giao, nền trong suốt).

## 5. Nhân vật có khớp

Mọi nhân vật dùng chung bộ tên xương: `Hips, Spine02, neck, Head, Left/RightArm, ForeArm, Hand, UpLeg, Leg, Foot` và hai hoạt ảnh `walk`, `run`.

- `needRid(id)` nạp nhân vật và chuẩn hoá tỉ lệ theo **độ cao khớp đầu** (1,5 m), để mũ, sừng hay mũ bảo hiểm không làm thân bị thu nhỏ.
- `makeRig(def)` tạo một bản sao có xương riêng, ghi lại tư thế nghỉ và chiều dài từng đoạn tay chân.
- `poseRig(g, P, …)` đặt người lên xe: hông vào yên, ngực nghiêng theo `lean`, tay và chân giải bằng bài toán hai khớp (`rigBend`) tới ghi-đông và gác chân. `P` lấy từ `RPOSE[<id xe>]` gồm `seat`, `bar`, `peg`, `lean`. Đấm, đá, giơ tay là dịch điểm đích của tay chân.
- `rigSet` / `rigAim2` xoay xương theo hướng trong hệ toạ độ của chính nhân vật, không phụ thuộc trục riêng của từng bộ xương.
- `poseRunner` lo các tư thế ngoài xe: té (lộn nhiều trục, ba kiểu nằm), chạy (hoạt ảnh `run`), ngồi ở trạm dừng, ngồi xổm dựng xe.
- `tintMat(mat, màu, chế độ, độ mạnh)` chèn đoạn shader đổi màu: chế độ 0 nhuộm vùng tối (quần áo đối thủ), chế độ 1 nhuộm vùng sáng (giáp người chơi, sơn xe).

## 6. Đường đua và bản đồ

- Đường đua là một tham số hoá `(s, x)`: `s` là quãng đường dọc tuyến, `x` là độ lệch ngang. `T.frame(s, out)` trả vị trí, hướng, độ cong `k`, độ dốc `g`.
- Bản đồ chia theo **quần xã** (`city`, `rural`, `coast`, `pass`, `bridge`) dạng danh sách `[tỉ lệ bắt đầu, tên]`.
- **Cầu**: `T.planBridges()` tự tìm đoạn thẳng (hoặc cong nhẹ) đủ dài để đặt một cầu lớn (dây văng, tới 320 m) và một cầu bé (vòm thép, 90 m), chèn chúng vào danh sách quần xã dưới tên `bridge`, và lưu vào `T.BRIDGES`. `T.setHeights()` nâng mặt đường thành vồng. `world.js` dựng mặt cầu, lan can, trụ, tháp, dây văng và dải sông.
- `world.dropSide(s)` cho biết phía nào lao ra là rơi (biển, vực; trên cầu trả `2` = cả hai phía).

## 7. Lưu trữ

`localStorage`, khoá `SAVE_KEY`. Một số trường: `coins`, `style` (xe), `bikes`, `char`, `chars`, `owned`/`equip` (vũ khí), `gear`, `items` (vật phẩm đếm số lượng, gồm `sayain`), `paint`/`paints`, `suit`/`suits`, các cấp nâng cấp (`engine`, `cc`, `armor`, `tires`, `nitro`), `lang`.

**Tài khoản (bản thử, chưa có máy chủ):** cửa sổ Đăng nhập / Đăng ký lưu danh sách tài khoản trong `motobrawl.accounts` (tên, muối, mã băm SHA-256 của muối + mật khẩu) và tài khoản hiện tại trong `motobrawl.user`. Mỗi tài khoản có khoá lưu riêng `motobrawl.v2:u:<tên>`; khách dùng `motobrawl.v2`. Đổi tài khoản thì trang tải lại. Khi có backend, chỉ cần thay phần lưu và kiểm tra tài khoản trong khối mã "Sign in / sign up" của `main.js`.

Có các bước chuyển đổi dữ liệu cũ chạy một lần lúc nạp (ví dụ `mig41`, đổi Sayain mua-một-lần thành 3 lượt).

## 8. Cửa hàng và kho đồ

- `renderShop()` vẽ theo `shopTab`: `bike`, `char`, `up`, `gear`, `wpn`, `inv`.
- Xem trước 3D (`pvStart`, `pvTick`, `pvShow`): **không tạo renderer thứ hai**. Cảnh xem trước được vẽ bằng renderer chính ở đầu mỗi khung hình rồi sao sang một `<canvas>` 2D; sau đó game vẽ đè lại khung hình của mình.
- Kho đồ (`invHtml`, `invAct`): xem, dùng, bán lại nửa giá (bấm hai lần để xác nhận).

## 9. Đa ngôn ngữ

Mọi chuỗi trong mã viết bằng tiếng Việt. `i18n.js` giữ bảng `[vi, en, ja, lo]`; một `MutationObserver` dịch văn bản trên trang theo bảng này. Tên riêng cần giữ nguyên được đăng ký qua `protect([...])`. Thêm chuỗi mới: thêm một dòng vào bảng `D`.

## 10. Mã cheat (chỉ để thử, sẽ gỡ khi phát hành)

Mở bảng nhập bằng `F2` hoặc phím `` ` ``. Ví dụ: `MAALLMAP` (mở mọi bản đồ), `MAMOKHOA`, `MAGIVEEX` (nhận Côn tay EX 150). Danh sách đầy đủ nằm ở cuối `main.js`.

## 11. Phím

| Phím | Chức năng |
|---|---|
| ← → / A D | lái |
| ↑ / W, ↓ / S | ga, phanh |
| `/` hoặc J | đấm / vũ khí |
| Space hoặc X | đá |
| Shift / N | nitro; khi đang chạy bộ: vật phẩm Siêu tốc |
| C / Q | bốc đầu |
| V / F | Sayain |
| K (giữ) | góc nhìn ngang |
| Esc / P | tạm dừng |

Khi đang chạy bộ nhặt xe, các phím lái (mũi tên / WASD) điều khiển nhân vật; không bấm gì thì nhân vật tự chạy về phía xe.

## 12. Kiểm thử

- Chưa có bộ test tự động. Các lần kiểm tra được làm bằng Playwright + SwiftShader qua hook `window.__moto` (chỉ có khi `?debug`).
- `tools/test/csp.py` chạy máy chủ có chính sách CSP giống trang artifact (`connect-src 'self'`). Nên thử ở đây trước khi xuất bản, vì máy chủ thường không lộ lỗi nạp mô hình.
- Chưa kiểm trên thiết bị thật (điện thoại, GPU yếu).

## 13. Giới hạn đã biết

- `main.js` rất lớn (một file). Tách module là việc nên làm trước khi mở rộng tiếp.
- Bộ mô hình nặng: tổng `dist/` khoảng 68 MB. Trên điện thoại chỉ nạp bộ thường, nhưng thời gian tải vẫn dài.
- Một số mô hình còn nhiều lượt vẽ hoặc nhiều tam giác (hai xe buýt, chiếc hatchback trắng, nhân vật Quỷ khổng lồ).
- Bản dịch tiếng Nhật và tiếng Lào chưa được người bản ngữ soát.
- Mô hình 3D gốc (GLB) không nằm trong repo.

## 14. Backend (dev100-api-center)

From v92 the game can run against the backend at `https://dev100-api-center.nhutnm.id.vn/api/v1/motobrawl` (20 endpoints: accounts, shop, inventory, race results, leaderboard, progress, config).

- `src/api.js` is the client. `src/main.js` holds the online layer (`NET`): with a player signed in, the server owns coins, items and what is equipped; a shop click changes the local save at once and the difference is then sent as buy / sell / upgrade / equip calls, and undone if the server refuses.
- Signed out, or with no backend reachable, the game plays from local storage exactly as before.
- **The signing key is never in this repository or in the browser.** `dist/api-config.js` only says `{ proxy: '/api/mb' }`. `dist/api/mb.js` is a Vercel serverless function that signs each request (HMAC-SHA256) and forwards it.

### Vercel setup

1. Project → Settings → Environment Variables, for Production (and Preview if used):
   - `MOTO_API_BASE` = `https://dev100-api-center.nhutnm.id.vn/api/v1/motobrawl`
   - `MOTO_APP_ID` = the app id
   - `MOTO_APP_SECRET` = the app secret
2. The project's Root Directory must be `dist` (so `dist/api/mb.js` is served as `/api/mb`).
3. Redeploy. Check `https://<site>/api/mb?p=/config` returns JSON with `"success":true`.

For a local test without the function, a file with `self.MOTO_API = { base, appId, appSecret }` also works (direct signing in the browser); keep such a file out of git.

## 15. Tải nhanh và cache (v92)

- `build.sh` chạy `mdlv.mjs` trước khi đóng gói: tạo `src/mdlv.js` chứa mã băm 8 ký tự của từng file model trong `dist/` và `dist/hd/`. Game gọi `tên.js?v=<mã>`, nên file không đổi giữ nguyên địa chỉ qua các bản build.
- `dist/vercel.json` đặt `Cache-Control: immutable, 1 năm` cho mọi `.js` có `?v=` hoặc `?b=`; `/api/*` là `no-store`.
- Bản HD chỉ được thử khi `MDLV['hd/<tên>']` tồn tại (không còn request 404).
- `mdlv.mjs` cũng sinh thẻ `<link rel="preload">` cho các model cuộc đua nào cũng cần; `build.sh` chèn vào chỗ `<!--PRELOAD-->` trong `index.html`.
- Loader đưa thẳng object glTF cho `GLTFLoader` (không stringify), và để trình duyệt tự giải mã `data:` khi host cho phép.
- Thêm hoặc sửa model xong phải chạy lại `./build.sh` để mã băm cập nhật.
