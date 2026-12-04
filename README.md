# MOTO BRAWL 3D: Highway Chaos

Game đua mô tô đường phố kết hợp đánh nhau, phong cách Road Rash, bối cảnh Việt Nam. Chạy trực tiếp trên trình duyệt (máy tính và điện thoại), dựng bằng Three.js.

> Phiên bản hiện tại: v24 (bản thử nghiệm). Chưa kiểm thử trên thiết bị thật.

## Mục lục

- [Tổng quan](#tổng-quan)
- [Chế độ chơi](#chế-độ-chơi)
- [Điều khiển](#điều-khiển)
- [Lối chơi](#lối-chơi)
- [Bản đồ và môi trường](#bản-đồ-và-môi-trường)
- [Giao thông và sự kiện trên đường](#giao-thông-và-sự-kiện-trên-đường)
- [Xe, nâng cấp và cửa hàng](#xe-nâng-cấp-và-cửa-hàng)
- [Chế độ Phượt](#chế-độ-phượt)
- [Cài đặt](#cài-đặt)
- [Công cụ kiểm thử](#công-cụ-kiểm-thử)
- [Kỹ thuật](#kỹ-thuật)
- [Giới hạn đã biết](#giới-hạn-đã-biết)
- [Lộ trình](#lộ-trình)

## Tổng quan

Bạn lái mô tô đua với tối đa 29 đối thủ trên đường có xe cộ thật: ô tô, xe buýt, xe ôm công nghệ, shipper, trẻ em đi xe đạp, bò băng ngang đường. Vừa chạy vừa đấm, đá, dùng vũ khí để hạ đối thủ, né cảnh sát, kiếm coin để mua xe và nâng cấp.

Điểm nổi bật:

- 19 đường đua khép kín và chế độ Phượt đường dài theo toạ độ thật.
- Thời tiết và thời điểm trong ngày thay đổi ngay trong cuộc đua.
- Va chạm theo mức độ: khựng, té, văng xe; người lái phải chạy bộ về dựng xe.
- Cảnh sát (ô tô hoặc mô tô) truy đuổi cả người chơi lẫn đối thủ.
- Sự nghiệp có khoá map, trùm, nhiệm vụ và kỷ lục.

## Chế độ chơi

| Chế độ | Mô tả |
|---|---|
| Đua | Đua nhiều vòng trên đường khép kín. Về top 3 để mở map kế tiếp. Một số map có trùm. |
| Phượt | Đi đường dài qua nhiều chặng, quản lý xăng và thể lực. Xem [Chế độ Phượt](#chế-độ-phượt). |

Trước khi đua có thể chọn: map, số xe đua, số vòng (từ 1 đến gấp đôi mặc định), thời điểm, thời tiết, mức đồ hoạ.

## Điều khiển

### Bàn phím

| Phím | Chức năng |
|---|---|
| ← → | Lái trái, phải |
| ↑ | Ga |
| ↓ | Phanh |
| SPACE | Đấm / dùng vũ khí |
| X | Đá |
| SHIFT | Nitro |
| C | Bốc đầu |

### Cảm ứng

- Hai nút mũi tên: lái. Xe tự lên ga.
- Nút PHANH, nút đấm, nút đá, nút nitro, nút bốc đầu.
- Có trình chỉnh vị trí và kích thước nút, và tuỳ chọn lái bằng nghiêng máy.

## Lối chơi

### Chiến đấu

- Áp sát đối thủ rồi đấm hoặc đá. Đá đẩy xa hơn; vũ khí đánh mạnh hơn.
- Có thể đánh cả xe ôm công nghệ, shipper và cảnh sát mô tô.
- Hạ gục đối thủ được coin và nitro.
- Đối thủ có tên và tính cách riêng, cũng tấn công lại.

### Va chạm

| Mức | Hậu quả |
|---|---|
| Nhẹ | Khựng lại, mất chút tốc độ |
| Mạnh | Té xe |
| Rất mạnh | Văng xe, người lái bay khỏi xe |

- Sau khi té, người lái nằm, đứng dậy, chạy bộ về xe và dựng xe lên. Đối thủ cũng theo đúng trình tự này.
- Khi đang chạy bộ, bị xe khác tông sẽ ngã tiếp và mất máu.
- Xe có độ bền, hư hỏng nhìn thấy được. Hỏng hết là thua.

### Lề đường

Có thể chạy lên lề, nhưng tốc độ bị ghìm, xe rung, mất nitro và có vật cản (gạch, đống cát, thùng gỗ, đá, bao rác). Chạm vật cản ở tốc độ cao sẽ té.

### Nitro và bốc đầu

- Nitro tăng tốc vài giây rồi tự nạp lại; hiệu ứng lửa phun màu cầu vồng.
- Bốc đầu kiếm thêm coin và nitro; giữ quá cao sẽ lật xe.

### Cảnh sát

- Đánh nhau, chạy quá tốc độ, đi ngược chiều làm tăng mức truy nã.
- Cảnh sát có thể là ô tô hoặc mô tô, xuất hiện cùng chiều hoặc ngược chiều rồi quay đầu đuổi.
- Cảnh sát có thể nhắm nhiều mục tiêu, kể cả đối thủ, và cũng có thể gặp tai nạn.
- Chạy thoát đủ lâu là cắt đuôi. Đứng yên cạnh cảnh sát là bị bắt.

### Nhiệm vụ, kỷ lục, sự nghiệp

- Mỗi cuộc đua có 3 nhiệm vụ phụ thưởng coin.
- Lưu kỷ lục theo từng map.
- Map mở dần theo thành tích; có map trùm.

## Bản đồ và môi trường

### Loại địa hình

| Loại | Đặc điểm |
|---|---|
| Thành phố | Nhà phố, ngã tư đèn đỏ, mật độ xe cao |
| Nông thôn | Ruộng đồng, nhiều loại cây (tre, chuối, cây cao, bụi, đống rơm), bò băng đường |
| Đèo | Dốc lên xuống thật, vách núi, lan can |
| Ven biển | Đường sát biển, hàng dừa |
| Kết hợp | Nhiều loại địa hình trong một đường |

Tất cả map có biển báo giao thông Việt Nam.

### Thời điểm

Sáng sớm, trưa, hoàng hôn, đêm. Thời điểm chuyển dần trong lúc đua.

### Thời tiết

Trời quang, nhiều mây, gió lớn, sương mù, mưa phùn, mưa rào, mưa tầm tã, bão, tuyết rơi. Thời tiết đổi ngẫu nhiên trong cuộc đua và ảnh hưởng độ bám đường, tầm nhìn.

Chi tiết khác:

- Cầu vồng có thể xuất hiện sau mưa ban ngày.
- Mây, đàn chim bay khi trời nắng.
- Máy bay thỉnh thoảng bay ngang trời.
- Tuyết phủ dần mặt đất khi tuyết rơi và tan khi hết.
- Ban đêm có xác suất gặp bóng ma nữ đứng bên đường.

## Giao thông và sự kiện trên đường

- Ô tô, xe buýt, xe cảnh sát.
- Xe ôm công nghệ (chạy một mình hoặc chở khách), shipper chở hàng và đồ ăn, trẻ em đi xe đạp. Logo và tên hãng trong game đều là tự chế (VIVU, SÓNG, GIAO LẸ, CƠM NÓNG).
- Đèn đỏ ở ngã tư, xe rẽ trái phải, xe dừng nhường người đi bộ.
- Xe say xỉn chạy ẩu (tỷ lệ thấp).
- Bò băng ngang đường ở nông thôn, người đi bộ, chó.
- Mật độ xe thay đổi theo thời điểm.

## Xe, nâng cấp và cửa hàng

Cửa hàng chia 4 tab: **XE**, **NÂNG CẤP**, **PHỤ KIỆN**, **VŨ KHÍ**.

- **Xe:** sport, naked, cruiser, scooter, cào cào, và hai mẫu mô hình 3D. Mỗi loại khác nhau về tốc độ, độ bền, độ lái và khả năng đi đường xấu.
- **Màu sơn:** nhiều màu cho xe của game.
- **Nâng cấp:** 6 cấp cho mỗi hạng mục.
- **Phụ kiện và vật phẩm hỗ trợ:** ví dụ bình xăng lớn, đồ đi mưa, khiên chống té.
- **Vũ khí:** thay cho đấm tay không.
- **Đồng hồ tốc độ:** 6 mẫu có xem trước (GP Digital, Kim cổ điển, LCD hổ phách, Neon, Carbon đôi, Tối giản), hiển thị tốc độ, số và vòng tua.

## Chế độ Phượt

Hai cung đường, dựng từ toạ độ gần đúng ngoài đời, có bản đồ chỉ đường kiểu dẫn đường vệ tinh:

| Cung | Dài | Chặng | Đi qua |
|---|---|---|---|
| TP.HCM → Đà Lạt | 305 km | 8 | Biên Hoà, Dầu Giây, Định Quán, đèo Chuối, Madagui, đèo Bảo Lộc, Di Linh, Đức Trọng, đèo Prenn |
| Đà Lạt → Nha Trang | 135 km | 4 | Thái Phiên, Lạc Dương, Đạ Sar, Hòn Giao, đèo Khánh Lê, Khánh Vĩnh, Diên Khánh |

Cơ chế:

- **Xăng:** hết xăng là dừng cuộc đi. Đổ xăng ở trạm, tốn coin.
- **Thể lực:** giảm dần, giảm nhanh hơn khi mưa và ban đêm. Ăn ở quán để hồi.
- **Nhà nghỉ:** cuối mỗi chặng, 100 coin, hồi đầy máu và thể lực, vá lốp, trời sang sáng.
- **Thủng lốp:** xảy ra ngẫu nhiên, xe chậm và lắc. Dừng hẳn để vá (50 coin), hoặc tới trạm xăng / nhà nghỉ.
- **Điểm check-in:** tại các địa danh, thưởng 100 coin lần đầu.
- Muốn dùng dịch vụ: tấp vào lề phải và dừng hẳn, sẽ có hoạt cảnh.
- Tiến độ lưu riêng cho từng cung.

## Cài đặt

- Mức đồ hoạ (có chế độ HD).
- Bật tắt khung thông số: FPS, ms mỗi khung, số lệnh vẽ, số tam giác, tỷ lệ điểm ảnh.
- Chỉnh nút cảm ứng, lái bằng nghiêng máy.
- Màn hướng dẫn 7 bước cho người mới, có thể bỏ qua và xem lại từ menu.
- Tiến trình lưu trên máy (localStorage).

## Công cụ kiểm thử

> Chỉ dùng để test. **Sẽ gỡ bỏ khi phát hành chính thức.**

Mở console nhập mã: nhấn `X` ba lần liên tiếp (máy tính) hoặc chạm 3 ngón 3 lần (điện thoại).

| Mã | Tác dụng |
|---|---|
| `MATANGHINH` | Tàng hình, không bị va chạm |
| `MACONGCOIN` | Cộng coin |
| `MADUNGYEN` | Đóng băng các xe khác |
| `MATHOITIET` | Đổi thời tiết |
| `MAHOIPHUC` | Hồi phục xe và người |
| `MAONEHIT` | Một đòn hạ gục |

## Kỹ thuật

- **Engine:** Three.js r0.184, đóng gói bằng esbuild.
- **Cấu trúc mã nguồn:**

| File | Nội dung |
|---|---|
| `src/main.js` | Vòng lặp game, vật lý, AI, cảnh sát, giao thông, HUD, cửa hàng, phượt |
| `src/track.js` | Dựng đường đua (khép kín và đường mở), độ cao đèo |
| `src/world.js` | Địa hình, nhà cửa, cây cối, biển báo, trạm dừng, ánh sáng theo giờ |
| `src/weather.js` | Mây, mưa, tuyết, sét, cầu vồng, chim, máy bay |
| `src/models.js` | Mô hình xe, người, động vật, phương tiện |
| `src/maps.js` | Dữ liệu map, xe, nâng cấp, thời tiết, cung phượt |
| `src/index.html` | Giao diện, HUD, menu |

- **Build:** chạy `./build.sh`, kết quả nằm trong `dist/` (`index.html`, `game.js`, `bike.json`, `bike2.json`, `char.json`).
- **Chạy thử:** mở `dist/` bằng một web server tĩnh bất kỳ, ví dụ `python3 -m http.server`.

## Giới hạn đã biết

- Chưa kiểm thử trên điện thoại thật: FPS, âm thanh, cảm ứng, cảm biến nghiêng.
- Trên di động một cảnh có khoảng 340–400 nghìn tam giác, máy yếu có thể giật.
- Dốc đèo là các đoạn gồ lên xuống, chưa theo cao độ thật của tuyến đường.
- Toạ độ cung phượt là gần đúng.
- Tuyết có thể xuất hiện ngẫu nhiên ở mọi map.
- Hai mô hình 3D (xe, nhân vật) do người dùng cung cấp; cần kiểm tra giấy phép trước khi phát hành thương mại.

## Lộ trình

- Đóng gói Android (Capacitor) để đưa lên Google Play.
- Bản web trên Vercel.
- Backend: đăng nhập, bảng xếp hạng online, lưu tiến độ lên cloud, sự kiện hằng ngày.
- Gỡ console cheat và các hook debug trước khi phát hành.


## Build và chạy

```sh
npm install
npm run build      # esbuild gộp src/main.js -> dist/game.js, đóng dấu số build vào dist/index.html
npm run serve      # mở http://127.0.0.1:5188
```

- `src/` — mã nguồn (three.js r0.184): `main.js` (vòng lặp game, vật lý, AI, cửa hàng, kho đồ), `world.js` (dựng bản đồ, cầu, công trường), `track.js` (đường đua, cao độ, vị trí cầu), `weather.js`, `models.js`, `maps.js` (dữ liệu map, xe, nhân vật, vật phẩm), `i18n.js` (VI/EN/JA/LO).
- `dist/` — bản chạy được: `index.html`, `game.js` và các mô hình 3D. Mỗi mô hình là một file `.js` gán dữ liệu glTF vào `self.__MDL[...]`, nạp bằng thẻ script (trang artifact của Claude chặn `fetch()` dữ liệu nhúng). `dist/hd/` là bộ mô hình nét cao cho máy tính.
- `tools/glb/` — script gltf-transform dùng để giảm lưới và nén texture các file GLB gốc (file GLB gốc không nằm trong repo).
- `tools/test/csp.py` — máy chủ thử có chính sách CSP giống trang artifact.

Tài liệu kỹ thuật chi tiết (kiến trúc, quy trình xử lý mô hình 3D, nhân vật có khớp, cầu, kho đồ, kiểm thử): xem [TECHNICAL.md](TECHNICAL.md).

Ghi chú: phần mô tả tính năng phía trên được viết ở một bản cũ hơn; các tính năng thêm sau (cầu, kho đồ, 17 nhân vật, hổ, người chạy bộ, tai nạn giao thông...) chưa được cập nhật vào đó.
