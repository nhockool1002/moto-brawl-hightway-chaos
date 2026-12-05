# Tự thêm một file GLB vào MOTO BRAWL 3D

Ba trường hợp: **xe chạy trên đường**, **xe máy trong cửa hàng**, **nhân vật trong cửa hàng**.
Cả ba đi cùng một đường: *thu nhỏ GLB → đóng gói thành `dist/<key>.js` → khai báo trong mã → build → thử*.

## 0. Chuẩn bị (làm một lần)

```sh
git clone https://github.com/nhockool1002/moto-brawl-hightway-chaos && cd moto-brawl-hightway-chaos
npm i                                   # esbuild + three
cd tools/glb
npm i @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer sharp
```

Vì sao phải đóng gói: bản artifact chặn `fetch`, nên model không nằm ở dạng `.glb` mà là một file `.js`
gán glTF (texture nhúng base64) vào `self.__MDL["<key>"]`. Game nạp bằng thẻ script.

**Giấy phép:** chỉ dùng model bạn có quyền dùng (CC0, CC-BY, tự làm, đã mua). Không dùng model rip từ game
thương mại. Model CC-BY phải ghi tác giả ở bước 5. Model có đuôi **NC** thì không dùng cho bản kiếm tiền.

## 1. Xem file trước

```sh
node insp.mjs in.glb      # số tam giác, texture, kích thước
node names.mjs in.glb     # tên từng phần + khung bao (để biết trục dài và phần thừa)
node sk.mjs in.glb        # xương và animation (cho nhân vật)
```

Việc hay gặp:

| Vấn đề | Lệnh |
|---|---|
| Có nền, bệ, mặt đất đi kèm | `node rmn.mjs in.glb out.glb <tên node> <tên node>…` |
| Model đặt chéo, không thẳng trục | `node rot.mjs in.glb out.glb` |
| Vật liệu kiểu specular-glossiness (ra màu đen/trắng) | `node mr.mjs in.glb out.glb` |
| Animation quá dài | `node trim.mjs in.glb out.glb <số giây>` |

## 2. Thu nhỏ

Mục tiêu để điện thoại chạy được: **xe ≤ 12–14k tam giác, file ≤ 1 MB**; nhân vật ≈ 10k tam giác.

```sh
# Xe ô tô / xe tải / xe buýt (gộp phần, texture 256)
TS=256 node veh5.mjs in.glb out.glb 12000 0.03

# Xe máy (texture 512)
node bike512.mjs in.glb out.glb 14000        # số tam giác mong muốn

# Nhân vật có xương
node chr.mjs in.glb out.glb 0.035 0.01

# Thú, vật thể có animation: <số tam giác> <cỡ texture> [tên animation giữ lại]
node wild.mjs in.glb out.glb 9000 256 Walk,Run
```

## 3. Đóng gói

```sh
node pack.mjs out.glb v_am5        # tạo dist/v_am5.js
```

Quy ước tên `key`: `v_…` xe trên đường, `b_…` xe máy cửa hàng, `r_<id>` nhân vật, `a_…` thú, `s_…` cảnh vật.

## 4. Khai báo trong mã

### 4a. Xe trên đường — `src/main.js`

1. Thêm key vào bảng `VEH`, đúng loại (`taxi`, `sedan`, `hatch`, `suv`, `van`, `truck`, `bus`, `amb`, `tuk`):

   ```js
   amb: ['v_am1', 'v_am2', 'v_am3', 'v_am4', 'v_am5'],
   ```

2. Thêm chiều dài thật (mét) vào `FITL`. Game tự co model về chiều dài này và tự tìm trục dài.
   **Xe quay ngược đầu thì ghi số âm.**

   ```js
   const FITL = { v_am5: 5.6, ... }      // quay ngược → v_am5: -5.6
   ```

3. Riêng xe cứu thương: muốn xe chỉ xuất hiện ở vùng nào thì thêm key vào `AMB_BY`
   (`rural`, `pass`, `coast`, `city`, `bridge`). Không thêm thì xe xuất hiện ở mọi vùng chưa có mẫu riêng.

Đèn chớp, còi, chạy nhanh, vượt đèn đỏ, lấn làn: tự có với mọi xe thuộc loại `amb`.

### 4b. Xe máy trong cửa hàng

1. `src/maps.js` → thêm vào `BIKES`:

   ```js
   { id: 'm_new', name: 'Sport X', desc: 'Mô tả ngắn', price: 12000, v: 3, hp: 6, steer: 1.0, rough: 0 },
   ```

   `v` = tốc độ cộng thêm (m/s; tốc độ gốc 58 m/s, Sport R600 là `v: 2.5`, `v: 500/3.6 - 58` là 500 km/h), `hp` = độ bền,
   `steer` = độ lái, `rough` = bám đường xấu. Thêm `noPaint: true` nếu không cho đổi màu sơn.

2. `src/main.js` → thêm vào `GLB` (file là `dist/b_new.js`):

   ```js
   m_new: { url: 'b_new.json', yaw: 0, len: 2.05 },
   ```

   `len` = chiều dài xe (mét). Đầu xe quay ngược thì đổi `yaw` giữa `0` và `Math.PI`.

3. Người ngồi lệch (tay không tới ghi đông, mông không chạm yên) → thêm một dòng `m_new` vào `RPOSE`:
   `seat: [cao, lùi]`, `bar: [cao, tới, rộng]`, `peg: [cao, tới]`, `lean` = độ chồm người.
   Không thêm thì dùng `RPOSE.def`.

4. Ảnh thẻ cửa hàng: chụp màn hình xe rồi `node thumb.mjs b_m_new anh.png` (tự cắt 360×214, nhúng vào `dist/th.js`).

### 4c. Nhân vật trong cửa hàng

Điều kiện của model — thiếu là **không dùng được**:

- Có skin + xương, tên xương đúng: `Hips`, `Spine02`, `neck`, `Head`, và mỗi bên `Left…/Right…`:
  `Arm`, `ForeArm`, `Hand`, `UpLeg`, `Leg`, `Foot`. Bộ xương khác tên phải đổi tên trong Blender trước.
- Có animation chạy tên `run` (không có thì game lấy animation đầu tiên).
- Đứng thẳng, mặt hướng +z.

Các bước:

1. Đóng gói thành `dist/r_<id>.js`: `node pack.mjs out.glb r_hero`
2. `src/maps.js` → thêm vào `CHARS`: `{ id: 'hero', name: 'Người hùng', price: 2500 },`
3. Ảnh thẻ: `node thumb.mjs c_hero anh.png`

Game tự co nhân vật về chiều cao chuẩn, không cần khai báo thêm.

## 5. Ghi công tác giả

`src/credits.js` → thêm một dòng `["Tên model", "Tác giả", "Giấy phép", "Link"]`. Màn hình About tự hiện.

## 6. Build và thử

```sh
cd ../..            # về gốc repo
./build.sh          # tạo dist/game.js + dist/index.html
npx serve dist      # mở http://localhost:3000/?debug
```

Kiểm: xe có quay đúng đầu không, bánh có chạm đất không, kích thước so với xe khác, FPS trên điện thoại.

## 7. Nếu game đang nối máy chủ

Xe / nhân vật mới bán trong cửa hàng phải có **cùng `id`** trong danh mục vật phẩm ở CMS (kèm giá),
nếu không máy chủ từ chối lệnh mua. Xe chạy trên đường (mục 4a) không liên quan máy chủ.

## 8. Phát hành

Commit `src/` + các file mới trong `dist/` rồi push — Vercel tự deploy. Đừng commit khoá bí mật.
