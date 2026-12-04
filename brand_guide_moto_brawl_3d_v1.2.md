# BRAND IDENTITY & STYLE GUIDE
## MOTO BRAWL 3D (PHIÊN BẢN ĐA NGÔN NGỮ)

**Phiên bản tài liệu:** 1.2 (đồng bộ với Game v29: đã triển khai 4 ngôn ngữ VI - EN - JA - LO)
**Thể loại:** Đua xe mô tô hành động đường phố
**Bối cảnh:** Đường phố, nông thôn và cung đường phượt Việt Nam
**Nền tảng:** Web Browser (Three.js) và Mobile (Android/Capacitor)
**Ngôn ngữ hỗ trợ:** Tiếng Việt (`vi`, ngôn ngữ gốc), Tiếng Anh (`en`), Tiếng Nhật (`ja`), Tiếng Lào (`lo`)

### Thay đổi so với bản 1.1

| Mục | Bản 1.1 | Bản 1.2 |
| :--- | :--- | :--- |
| Ngôn ngữ trong game | Định hướng | Đã triển khai, người chơi đổi tuỳ ý trong menu |
| Logo | Bản tối giản, bỏ phụ đề | Đã đưa vào game (màn hình tải, menu, favicon) |
| File ngôn ngữ | Chưa có | Đã có `locales/vi.json`, `en.json`, `ja.json`, `lo.json` (501 mục) |
| Bảng thuật ngữ | 8 mục | Mở rộng, thêm quy tắc danh từ riêng |
| Quy tắc kỹ thuật bản địa hoá | Chưa có | Thêm Mục 6 |
| Tên trong tiêu đề trang | MOTO BRAWL 3D: Highway Chaos | MOTO BRAWL 3D |

---

## 1. TỔNG QUAN THƯƠNG HIỆU

### 1.1. Tuyên ngôn thương hiệu
**MOTO BRAWL 3D** là game đua mô tô kết hợp đối kháng tốc độ cao, đặt trong bối cảnh đường phố và các cung đường phượt Việt Nam. Trò chơi hướng tới trải nghiệm bùng nổ, hài hước và kịch tính cho cả người chơi trong nước lẫn quốc tế.

### 1.2. Chiến lược định danh đa ngôn ngữ
* **Tên thương hiệu chính:** giữ cố định **MOTO BRAWL 3D** ở mọi thị trường và mọi gói ngôn ngữ.
* **Tiêu đề phụ theo khu vực** (chỉ dùng trên Store và Marketing, không đưa vào logo, không hiển thị trong game):

| Ngôn ngữ | Tiêu đề Store |
| :--- | :--- |
| EN | MOTO BRAWL 3D: Highway Chaos |
| VI | MOTO BRAWL 3D: Đại Chiến Đường Phố |
| JA | MOTO BRAWL 3D: ハイウェイ・カオス |
| LO | MOTO BRAWL 3D: ສົງຄາມຄວາມໄວ |

* **Khẩu hiệu trong game** (đã dịch, hiển thị dưới logo):

| | Màn hình tải | Menu |
| :--- | :--- | :--- |
| VI | Tốc độ không luật lệ · Đường phố là chiến trường | Đua gắt · Đánh rát · Phượt tới bến |
| EN | No rules. The street is the battlefield. | Race hard · Hit harder · Ride far |
| JA | ルール無用。ストリートが戦場だ。 | 激走・激闘・どこまでも |
| LO | ຄວາມໄວບໍ່ມີກົດ · ຖະໜົນຄືສະໜາມຮົບ | ແຂ່ງແຮງ · ຕີໜັກ · ທ່ຽວໄກ |

### 1.3. Tính cách thương hiệu
1. **Bụi bặm và tự do:** đậm chất đường phố, phóng khoáng.
2. **Đậm chất Việt Nam:** văn hoá giao thông Việt Nam (xe ôm công nghệ, shipper, cột điện, quán phở, đèo dốc) là dấu ấn riêng với người chơi quốc tế.
3. **Kịch tính và hài hước:** đồ hoạ low-poly gọn gàng, va chạm vui nhộn, cảm giác tốc độ mạnh.

---

## 2. HỆ THỐNG LOGO

### 2.1. Nguyên tắc "Icon-First, Minimal Text"
* Không có phụ đề hay khẩu hiệu trong logo.
* Ý "hỗn loạn đường phố" được truyền tải bằng hình: bánh xe, vệt nitro cầu vồng, sợi xích, tia lửa va chạm.
* Chữ duy nhất: **MOTO BRAWL** và khối **3D**. Không dịch, không phiên âm sang kana hay chữ Lào.

### 2.2. File logo chuẩn
* `logo.svg` (bản ngang, dùng chung cho cả 4 ngôn ngữ): đã dùng ở màn hình tải và menu chính.
* `icon.svg` (bản vuông 1:1): bánh xe + xích + vệt nitro + khối "3D", không có chữ dài. Đang dùng làm favicon; là nguồn cho Adaptive App Icon.

Mã SVG gốc của logo ngang giữ nguyên như bản 1.1 (khung khiên vàng, bánh xe viền đỏ, hai vạch tốc độ xanh lá và cyan dưới khối 3D).

### 2.3. Lưu ý kỹ thuật về chữ trong logo
Chữ trong SVG dùng `Arial Black` / `Impact`. Thiết bị Android không có hai font này nên nét chữ sẽ lệch nhẹ. Trước khi phát hành lên Store cần chuyển chữ thành nét vẽ (outline) để logo giống nhau trên mọi máy. Việc này **chưa làm**.

### 2.4. Vùng an toàn và điều cấm
* Vùng trống tối thiểu quanh logo bằng chiều cao khối "3D".
* Chiều rộng tối thiểu 160px.
* Không kéo giãn, không đổi màu chữ BRAWL sang màu tối, không thêm phụ đề vào logo.

---

## 3. BẢNG MÀU

### 3.1. Màu chủ đạo
| Tên màu | HEX | Vai trò |
| :--- | :--- | :--- |
| Asphalt Dark | `#18191C` | Nền HUD, cửa hàng |
| Hazard Gold | `#F5B800` | Nhận diện, coin, tab đang chọn, thanh chỉ số |
| Signal Red | `#E63946` | Nguy hiểm, truy nã, khối "3D", cảnh báo đi sai đường |

### 3.2. Màu chức năng
| Tên màu | HEX | Vai trò |
| :--- | :--- | :--- |
| Emerald Active | `#28A745` | Đang dùng, thể lực, nhiệm vụ hoàn thành |
| Nitro Cyan | `#00C2FF` | Thanh nitro, dẫn đường |
| Concrete Grey | `#2C2E33` | Thẻ vật phẩm, viền nút |
| Pure Signal White | `#F8F9FA` | Văn bản chính, số đo |
| Mute Grey | `#B0B5BD` | Chú thích phụ |

### 3.3. Dải màu hiệu ứng
* **Nitro Rainbow:** `#FF0055` → `#FF9900` → `#FFE047` → `#00FF88` → `#00CCFF`.
* **Sayain Gold** (vật phẩm đặc biệt): lõi `#FFE047`, quầng `#FFB020`, rìa `#FF8A00`. Chỉ dùng cho hào quang Sayain và nút kích hoạt của nó, không dùng cho UI thường để giữ độ hiếm.

Màu là kênh thông tin chính: người chơi ở mọi ngôn ngữ phải hiểu trạng thái (đang dùng, nguy hiểm, nitro) mà không cần đọc chữ.

---

## 4. HỆ THỐNG CHỮ ĐA NGÔN NGỮ

### 4.1. Bộ font đang dùng trong game
| Vai trò | Font | Ghi chú |
| :--- | :--- | :--- |
| Số đo và HUD (mọi ngôn ngữ) | Barlow Condensed 700/800/900 | Tốc độ, số, thời gian, hạng |
| Tiêu đề VI và EN | Barlow Condensed 800 | |
| Nội dung VI và EN | Be Vietnam Pro 400/500/700 | Mô tả, hướng dẫn |
| JA (tiêu đề và nội dung) | Noto Sans JP 700/900 | Tự động thay khi ký tự không có trong Barlow |
| LO (tiêu đề và nội dung) | Noto Sans Lao 500/700 | Tự động thay tương tự |

Chuỗi font khai báo một lần: `'Barlow Condensed','Noto Sans JP','Noto Sans Lao', …`. Trình duyệt tự chọn font theo từng ký tự, nên số và chữ Latin luôn là Barlow Condensed ở cả 4 ngôn ngữ.

**Lưu ý phát hành:** game đang tải font từ Google Fonts. Bản Android (offline) phải nhúng file font vào app, nếu không tiếng Nhật và tiếng Lào sẽ rơi về font hệ thống.

### 4.2. Quy tắc layout chống tràn chữ
* `line-height: 1.35` cho nút, thẻ và đoạn mô tả khi ngôn ngữ là `ja` hoặc `lo` (đã áp dụng).
* `letter-spacing: 0` cho `ja` và `lo`; giãn chữ chỉ dùng cho chữ Latin in hoa.
* Nút hành động và banner dùng `clamp()` để tự thu nhỏ cỡ chữ ở `ja` và `lo`.
* Tiếng Việt và tiếng Lào dài hơn tiếng Anh khoảng 20–30%: mọi khung chứa chữ phải co giãn (`flex`, `min-width`), không đặt chiều rộng cố định.
* Không viết hoa bằng CSS cho `ja` và `lo` (không có khái niệm chữ hoa).

---

## 5. GIAO DIỆN VÀ BIỂU TƯỢNG HOÁ

### 5.1. Icon phổ quát (không cần dịch)
* Coin vàng, nắm đấm (hạ gục), ngôi sao (truy nã), loa và nút tạm dừng.
* Nút điều khiển cảm ứng dùng hoàn toàn bằng ký hiệu: mũi tên, biển PHANH, nắm đấm, bàn chân, tia chớp, xe bốc đầu, dấu ✦ (Sayain).
* Cảnh báo đi sai đường: bảng đỏ nhấp nháy + **mũi tên xanh trên minimap** chỉ hướng quay lại. Mũi tên là tín hiệu chính, chữ chỉ là phụ.

Ngoại lệ còn tồn tại: nút phanh cảm ứng đang ghi chữ "PHANH". Cần đổi sang biểu tượng để đúng nguyên tắc.

### 5.2. Bộ chuyển ngôn ngữ
* Vị trí: hàng tuỳ chọn ở menu chính, nút **NGÔN NGỮ**.
* Mỗi lần bấm xoay vòng: Tiếng Việt → English → 日本語 → ລາວ.
* Tên ngôn ngữ luôn viết bằng chính ngôn ngữ đó, không dịch.
* Đổi ngay lập tức, không tải lại game; lựa chọn được lưu.
* Chưa tự nhận diện ngôn ngữ thiết bị; mặc định là tiếng Việt.

### 5.3. Bảng thuật ngữ cốt lõi

| Tiếng Việt | English | 日本語 | ລາວ |
| :--- | :--- | :--- | :--- |
| ĐUA | RACE | レース | ແຂ່ງລົດ |
| PHƯỢT | ROAD TRIP | ツーリング | ທ່ອງທ່ຽວ |
| GIẢI ĐẤU | TOURNAMENT | トーナメント | ການແຂ່ງຂັນ |
| CỬA HÀNG | GARAGE | ガレージ | ຮ້ານຄ້າ |
| XE | BIKES | バイク | ລົດຈັກ |
| NÂNG CẤP | UPGRADES | アップグレード | ອັບເກຣດ |
| PHỤ KIỆN | GEAR | アクセサリー | ອຸປະກອນ |
| VŨ KHÍ | WEAPONS | 武器 | ອາວຸດ |
| ĐANG DÙNG | EQUIPPED | 装備中 | ກຳລັງໃຊ້ |
| TAY KHÔNG | FISTS | 素手 | ມືເປົ່າ |
| XUẤT PHÁT | START | スタート | ເລີ່ມ |
| HẠNG | POS | 順位 | ອັນດັບ |
| VÒNG | LAP | 周 | ຮອບ |
| NHIỆM VỤ | MISSIONS | ミッション | ພາລະກິດ |
| KỶ LỤC | RECORDS | 記録 | ສະຖິຕິ |
| CẢNH SÁT | POLICE | 警察 | ຕຳຫຼວດ |
| ĐI SAI ĐƯỜNG | WRONG WAY | 逆走 | ຜິດທາງ |
| BỐC ĐẦU | WHEELIE | ウィリー | ຍົກລໍ້ |
| LỄ TRAO GIẢI | PRIZE GIVING | 表彰式 | ພິທີມອບລາງວັນ |
| HUY CHƯƠNG VÀNG / BẠC / ĐỒNG | GOLD / SILVER / BRONZE MEDAL | 金 / 銀 / 銅メダル | ຫຼຽນຄຳ / ເງິນ / ທອງແດງ |

Giữ nguyên, không dịch: **NITRO**, **COIN**, **KM/H**, **RPM**, **3D**, **Sayain**.

### 5.4. Danh từ riêng giữ nguyên tiếng Việt
Ở mọi ngôn ngữ, các tên sau hiển thị đúng như bản gốc:
* Tên map (Hẻm Nhỏ, Vòng Chợ, Đèo Mây…).
* Tên tay đua và trùm (Tư Lì, Út Nitro, Ông Trùm Xa Lộ…).
* Địa danh trên cung phượt (Biên Hòa, Định Quán, Đèo Bảo Lộc…).
* Thương hiệu giả lập trong bối cảnh (VIVU, SÓNG, GIAO LẸ, CƠM NÓNG).
* Biển hiệu và biển báo trong thế giới 3D, bảng cổ vũ của khán giả.

Tên giải đấu được dịch (Cúp Tân Binh → Rookie Cup…), vì đây là nhãn giao diện chứ không phải địa danh.

---

## 6. QUY TẮC KỸ THUẬT BẢN ĐỊA HOÁ

1. **Tiếng Việt là ngôn ngữ nguồn.** Mã nguồn viết chuỗi tiếng Việt; các ngôn ngữ khác là bảng tra từ chuỗi tiếng Việt (`src/i18n.js`, xuất ra `locales/*.json`).
2. **Khoá dịch là chính chuỗi tiếng Việt.** Sửa câu tiếng Việt trong code thì phải sửa khoá tương ứng trong bảng dịch.
3. **Chuỗi ghép lúc chạy** (có số, có tên) được dịch theo cụm. Vì vậy trật tự từ ở tiếng Nhật trong vài câu ghép chưa tự nhiên (ví dụ "撃破 3 ライバル"). Khi cần chuẩn, chuyển câu đó thành một khoá nguyên vẹn có chỗ giữ số.
4. **Thiếu bản dịch** thì rơi về tiếng Anh, thiếu nữa thì về tiếng Việt. Không bao giờ hiện ô vuông hay khoá kỹ thuật.
5. **Chữ vẽ trên canvas** (đồng hồ tốc độ, bản đồ dẫn đường) gọi hàm dịch trực tiếp.
6. **Console cheat** là công cụ test, không dịch đầy đủ và sẽ gỡ khi phát hành.

### Chất lượng bản dịch hiện tại
| Ngôn ngữ | Tình trạng |
| :--- | :--- |
| VI | Gốc |
| EN | Dịch đầy đủ, cần một lượt biên tập |
| JA | Dịch máy có chỉnh, **cần người bản ngữ rà soát** trước khi phát hành |
| LO | Dịch máy, **bắt buộc cần người bản ngữ rà soát**; một số câu dài được rút gọn |

---

## 7. PHONG CÁCH ĐỒ HOẠ VÀ BỐI CẢNH

* Bối cảnh Việt Nam giữ nguyên ở mọi ngôn ngữ (xem 5.4): đây là "linh hồn" của sản phẩm.
* Low-poly stylized, ánh sáng theo thời điểm, thời tiết thay đổi trong màn chơi (kể cả tuyết), không hiện thông báo chữ khi thời tiết đổi.
* Khán giả ở vạch đích là người có khớp xương, mỗi người một hành động; bảng cổ vũ giữ tiếng Việt.
* Hiệu ứng thương hiệu: nitro cầu vồng, hào quang Sayain vàng cam, pháo hoa khi về đích.

---

## 8. DANH SÁCH TÀI SẢN CẦN TRIỂN KHAI

- [x] Brand Guide v1.2
- [x] Logo SVG tối giản đa ngôn ngữ, đã đưa vào game
- [x] Icon vuông SVG (đang dùng làm favicon)
- [x] Bộ file ngôn ngữ `locales/vi.json`, `en.json`, `ja.json`, `lo.json`
- [x] Bộ chuyển ngôn ngữ trong game
- [ ] Rà soát bản dịch JA và LO bởi người bản ngữ
- [ ] Chuyển chữ trong logo thành nét vẽ
- [ ] Nhúng font (Barlow Condensed, Be Vietnam Pro, Noto Sans JP, Noto Sans Lao) cho bản Android
- [ ] Đổi nút "PHANH" sang biểu tượng
- [ ] Tự nhận diện ngôn ngữ thiết bị ở lần mở đầu
- [ ] Adaptive App Icon 512×512 px
- [ ] 4 bộ Screenshot và Feature Graphic cho Google Play (chung nền, đổi tiêu đề theo ngôn ngữ)
